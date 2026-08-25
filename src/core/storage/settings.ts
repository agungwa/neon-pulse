/**
 * Typed wrapper over chrome.storage.local for user settings.
 */

import { PLAN_RATES, type PlanRates } from '../pricing';

export interface UsageSpikeSettings {
  enabled: boolean;
  /** Multiplier over the 7-day baseline that counts as a spike. */
  spikeThresholdMultiplier: number;
}

export interface BudgetSettings {
  enabled: boolean;
  /** Maximum projected month-end org cost in USD. */
  budgetLimitUsd: number;
}

export interface Settings {
  apiKey: string;
  orgId: string | null;
  plan: 'launch' | 'scale';
  /** Custom rates overriding plan defaults; null fields fall back to the plan. */
  customRates: Partial<PlanRates> | null;
  /** Polling interval in minutes (5–120). */
  pollIntervalMinutes: number;
  alerts: {
    usageSpike: UsageSpikeSettings;
    newProject: { enabled: boolean };
    apiKeyActivity: { enabled: boolean };
    budget: BudgetSettings;
  };
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: '',
  orgId: null,
  plan: 'launch',
  customRates: null,
  pollIntervalMinutes: 30,
  alerts: {
    usageSpike: { enabled: true, spikeThresholdMultiplier: 3 },
    newProject: { enabled: true },
    apiKeyActivity: { enabled: true },
    budget: { enabled: true, budgetLimitUsd: 50 },
  },
};

const SETTINGS_KEY = 'settings';

export async function getSettings(): Promise<Settings> {
  const result = await chrome.storage.local.get(SETTINGS_KEY);
  // Deep-merge defaults so new fields appear after extension updates.
  const stored = result[SETTINGS_KEY] as Partial<Settings> | undefined;
  if (!stored) return structuredClone(DEFAULT_SETTINGS);
  return {
    ...structuredClone(DEFAULT_SETTINGS),
    ...stored,
    alerts: {
      ...DEFAULT_SETTINGS.alerts,
      ...(stored.alerts ?? {}),
      usageSpike: { ...DEFAULT_SETTINGS.alerts.usageSpike, ...(stored.alerts?.usageSpike ?? {}) },
      budget: { ...DEFAULT_SETTINGS.alerts.budget, ...(stored.alerts?.budget ?? {}) },
    },
  };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
}

/** Effective rates = custom overrides on top of the plan defaults. */
export function effectiveRates(settings: Settings): PlanRates {
  return { ...PLAN_RATES[settings.plan], ...(settings.customRates ?? {}) };
}

export function watchSettings(callback: (settings: Settings) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && SETTINGS_KEY in changes) callback(changes[SETTINGS_KEY].newValue);
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
