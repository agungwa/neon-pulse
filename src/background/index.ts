/**
 * Background service worker: polls the Neon API on a schedule, runs alert rules,
 * updates the action badge, and shows notifications for new alerts.
 */

import {
  createNeonClient,
  listOrganizations,
  listProjects,
  getProjectConsumption,
  listOrgApiKeys,
} from '../core/neonApi';
import { computeProjectCosts, periodStart } from '../core/costService';
import { effectiveRates, getSettings } from '../core/storage/settings';
import {
  getSnapshot,
  saveSnapshot,
  getCachedSnapshot,
  setCachedSnapshot,
  type MonitorSnapshot,
} from '../core/storage/snapshots';
import { buildContext, createAlertEngine } from '../core/alerts';
import { buildMonthRecord, monthBounds, toMonthString } from '../core/history';
import { saveApiMonthlyRecords } from '../core/storage/history';

const ALARM_NAME = 'neon-poll';
const REFRESH_MESSAGE = 'refresh';

function toIsoWithZ(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

async function poll(notify = true): Promise<void> {
  const settings = await getSettings();
  if (!settings.apiKey) return;

  const client = createNeonClient(settings.apiKey);
  const orgs = await listOrganizations(client);
  const org = (settings.orgId && orgs.find((o) => o.id === settings.orgId)) || orgs[0];
  if (!org) throw new Error('No organizations found for this API key');

  const now = new Date();
  const [projects, consumption, apiKeys] = await Promise.all([
    listProjects(client),
    getProjectConsumption(client, {
      orgId: org.id,
      from: toIsoWithZ(periodStart(now)),
      to: toIsoWithZ(now),
    }),
    listOrgApiKeys(client, org.id),
  ]);

  const snapshot: MonitorSnapshot = {
    fetchedAt: now.toISOString(),
    orgId: org.id,
    orgName: org.name,
    plan: org.plan,
    projects,
    consumption,
    apiKeys,
    costs: computeProjectCosts(consumption, effectiveRates(settings), now),
  };

  const previous = getCachedSnapshot() ?? (await getSnapshot());
  const engine = createAlertEngine();
  const fresh = await engine.run(buildContext(previous, snapshot, settings));

  await saveSnapshot(snapshot);
  setCachedSnapshot(snapshot);
  await updateBadge();

  // Refresh monthly history: current month from the snapshot, previous month
  // from the consumption API (the oldest period it serves).
  try {
    const rates = effectiveRates(settings);
    const currentMonth = toMonthString(now);
    const prevMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const prevMonth = toMonthString(prevMonthDate);
    const { start, end } = monthBounds(prevMonth);
    const prevConsumption = await getProjectConsumption(client, {
      orgId: org.id,
      from: toIsoWithZ(start),
      to: toIsoWithZ(end),
      granularity: 'monthly',
    });
    await saveApiMonthlyRecords([
      buildMonthRecord(snapshot.consumption, rates, currentMonth),
      buildMonthRecord(prevConsumption, rates, prevMonth),
    ]);
  } catch {
    // History refresh is best-effort; monitoring continues without it.
  }

  if (notify && fresh.length > 0) {
    const top = fresh[0];
    await chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title: `Neon Pulse: ${fresh.length} new alert${fresh.length > 1 ? 's' : ''}`,
      message: `${top.title} — ${top.detail}`,
      priority: fresh.some((a) => a.severity === 'critical') ? 2 : 1,
    });
  }
}

async function updateBadge(): Promise<void> {
  const { alerts } = await chrome.storage.local.get('alerts');
  const unread = ((alerts as { read: boolean }[] | undefined) ?? []).filter((a) => !a.read).length;
  await chrome.action.setBadgeBackgroundColor({ color: '#e5484d' });
  if (unread > 0) {
    await chrome.action.setBadgeText({ text: unread > 99 ? '99+' : String(unread) });
  } else {
    await chrome.action.setBadgeText({ text: '' });
  }
}

async function scheduleAlarm(): Promise<void> {
  const settings = await getSettings();
  const minutes = Math.min(Math.max(settings.pollIntervalMinutes, 5), 120);
  await chrome.alarms.clear(ALARM_NAME);
  await chrome.alarms.create(ALARM_NAME, { periodInMinutes: minutes });
}

chrome.runtime.onInstalled.addListener(() => {
  void scheduleAlarm();
  void updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  void updateBadge();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) void poll();
});

// Popup/dashboard can request an immediate refresh.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === REFRESH_MESSAGE) {
    poll(false)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true; // keep the message channel open for the async response
  }
});

// Re-schedule when the interval setting changes.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && 'settings' in changes) void scheduleAlarm();
});

export {}; // module scope
