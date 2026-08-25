/**
 * Builds monthly cost records from the consumption API.
 * The API only serves the current and previous billing period.
 */

import type { ProjectConsumption } from './neonApi/types';
import { computeCostsForRange } from './costService';
import type { PlanRates } from './pricing';
import type { MonthlyRecord } from './storage/history';

export function monthBounds(month: string): { start: Date; end: Date } {
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5, 7)) - 1;
  return {
    start: new Date(Date.UTC(year, mon, 1)),
    end: new Date(Date.UTC(year, mon + 1, 1)),
  };
}

export function toMonthString(date: Date): string {
  return date.toISOString().slice(0, 7);
}

/** Convert consumption (any granularity) for a month into a MonthlyRecord. */
export function buildMonthRecord(
  consumption: ProjectConsumption[],
  rates: PlanRates,
  month: string,
): MonthlyRecord {
  const { start, end } = monthBounds(month);
  const summary = computeCostsForRange(consumption, rates, start, end);
  const byProject: Record<string, number> = {};
  for (const p of summary.projects) {
    if (p.total > 0) byProject[p.projectId] = p.total;
  }
  return {
    month,
    byProject,
    total: summary.orgTotal,
    source: 'api',
  };
}
