/**
 * Alert engine: runs all rules on each poll, merges results with stored history,
 * dedupes by alert id, persists, and returns newly-fired alerts.
 */

import type { AlertRecord } from '../storage/snapshots';
import { getAlerts, saveAlerts } from '../storage/snapshots';
import type { MonitorSnapshot } from '../storage/snapshots';
import type { Settings } from '../storage/settings';
import type { AlertRule, AlertRuleContext } from './types';
import { createUsageSpikeRule } from './rules/usageSpike';
import { createNewProjectRule } from './rules/newProject';
import { createApiKeyActivityRule } from './rules/apiKeyActivity';
import { createBudgetRule } from './rules/budget';

export function createAlertEngine(): {
  rules: AlertRule[];
  run(context: AlertRuleContext): Promise<AlertRecord[]>;
} {
  const rules: AlertRule[] = [
    createUsageSpikeRule(),
    createNewProjectRule(),
    createApiKeyActivityRule(),
    createBudgetRule(),
  ];

  return {
    rules,
    async run(context): Promise<AlertRecord[]> {
      const fired = rules.flatMap((rule) => rule.evaluate(context));
      if (fired.length === 0) return [];

      const existing = await getAlerts();
      const existingIds = new Set(existing.map((a) => a.id));
      const fresh = fired.filter((a) => !existingIds.has(a.id));
      if (fresh.length === 0) return [];

      // Newest first, capped in saveAlerts.
      await saveAlerts([...fresh, ...existing]);
      return fresh;
    },
  };
}

/** Context helper for the background poll. */
export function buildContext(
  previous: MonitorSnapshot | null,
  current: MonitorSnapshot,
  settings: Settings,
): AlertRuleContext {
  return { previous, current, settings };
}
