import type { AlertRule } from '../types';
import type { AlertRecord } from '../../storage/snapshots';
import { formatCurrency } from '../../../shared/format';

/** Fires when the projected month-end org cost exceeds the configured budget. */
export function createBudgetRule(): AlertRule {
  return {
    id: 'budget',
    evaluate({ current, settings }): AlertRecord[] {
      const budget = settings.alerts.budget;
      if (!budget.enabled) return [];
      const projected = current.costs.orgProjected;
      if (projected <= budget.budgetLimitUsd) return [];

      // Dedupe per period month so it reminds, but does not spam, every poll.
      const month = new Date().toISOString().slice(0, 7);
      return [
        {
          id: `budget:${month}`,
          kind: 'budget',
          severity: projected > budget.budgetLimitUsd * 2 ? 'critical' : 'warning',
          title: 'Projected spend exceeds budget',
          detail:
            `Projected month-end cost is ${formatCurrency(projected)}, ` +
            `above your ${formatCurrency(budget.budgetLimitUsd)} budget ` +
            `(${formatCurrency(current.costs.orgTotal)} accrued so far).`,
          timestamp: new Date().toISOString(),
          read: false,
        },
      ];
    },
  };
}
