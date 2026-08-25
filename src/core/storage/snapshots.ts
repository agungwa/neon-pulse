/**
 * Snapshots of the last observed state, used for alert diffs and offline rendering.
 */

import type { ApiKeyInfo, Project, ProjectConsumption } from '../neonApi/types';
import type { CostSummary } from '../costService';

export interface MonitorSnapshot {
  fetchedAt: string; // ISO timestamp
  orgId: string;
  orgName: string;
  plan: string;
  projects: Project[];
  consumption: ProjectConsumption[];
  apiKeys: ApiKeyInfo[];
  costs: CostSummary;
}

export interface AlertRecord {
  id: string;
  kind: 'usage-spike' | 'new-project' | 'api-key' | 'budget';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  projectId?: string;
  timestamp: string; // ISO
  read: boolean;
}

const SNAPSHOT_KEY = 'snapshot';
const ALERTS_KEY = 'alerts';
const MAX_ALERTS = 200;

export async function getSnapshot(): Promise<MonitorSnapshot | null> {
  const result = await chrome.storage.local.get(SNAPSHOT_KEY);
  return (result[SNAPSHOT_KEY] as MonitorSnapshot | undefined) ?? null;
}

export async function saveSnapshot(snapshot: MonitorSnapshot): Promise<void> {
  await chrome.storage.local.set({ [SNAPSHOT_KEY]: snapshot });
}

export async function getAlerts(): Promise<AlertRecord[]> {
  const result = await chrome.storage.local.get(ALERTS_KEY);
  return (result[ALERTS_KEY] as AlertRecord[] | undefined) ?? [];
}

export async function saveAlerts(alerts: AlertRecord[]): Promise<void> {
  await chrome.storage.local.set({ [ALERTS_KEY]: alerts.slice(0, MAX_ALERTS) });
}

export async function markAllAlertsRead(): Promise<void> {
  const alerts = await getAlerts();
  await saveAlerts(alerts.map((a) => ({ ...a, read: true })));
}

export async function clearAlerts(): Promise<void> {
  await saveAlerts([]);
}

/** One-shot in-memory cache so popup/dashboard render instantly while refreshing. */
let cachedSnapshot: MonitorSnapshot | null = null;
export function getCachedSnapshot(): MonitorSnapshot | null {
  return cachedSnapshot;
}
export function setCachedSnapshot(snapshot: MonitorSnapshot | null): void {
  cachedSnapshot = snapshot;
}
