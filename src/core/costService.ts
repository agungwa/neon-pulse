/**
 * Aggregates consumption data into per-project daily cost series,
 * month-to-date totals, and month-end projections.
 *
 * Allowances are applied per project, matching Neon's billing model:
 * - Compute: the first `freeCuHoursPerProject` CU-hours each period are free;
 *   attributed progressively across days.
 * - Storage: free GB-months are subtracted from the period total; daily costs
 *   are scaled proportionally.
 * - Branches: accrued branch-days / days-in-period = branch count; billable =
 *   max(0, count - freeBranchesPerProject); charged as full branch-months
 *   (a branch existing mid-month is projected to a full month, like Neon).
 */

import type { MetricName, ProjectConsumption } from './neonApi/types';
import { rawMetricCost, type PlanRates } from './pricing';
import { GB } from '../shared/constants';

export interface DailyCost {
  date: string; // YYYY-MM-DD
  cost: number;
  byMetric: Partial<Record<MetricName, number>>;
}

export interface ProjectCosts {
  projectId: string;
  daily: DailyCost[];
  /** Cost accrued so far this billing period. */
  total: number;
  byMetric: Partial<Record<MetricName, number>>;
  /** Straight-line projection to the end of the billing period. */
  projectedTotal: number;
}

export interface CostSummary {
  projects: ProjectCosts[];
  orgTotal: number;
  orgProjected: number;
}

/** First day of the current billing period (calendar month) in UTC. */
export function periodStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** End of the current billing period (start of next calendar month) in UTC. */
export function periodEnd(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

function daysBetween(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / 86_400_000;
}

export function computeProjectCosts(
  consumption: ProjectConsumption[],
  rates: PlanRates,
  now = new Date(),
): CostSummary {
  return computeCostsForRange(consumption, rates, periodStart(now), periodEnd(now), now);
}

/**
 * Cost computation for an explicit period. Works with both daily and monthly
 * granularity data (monthly aggregates = sum of dailies for every metric).
 */
export function computeCostsForRange(
  consumption: ProjectConsumption[],
  rates: PlanRates,
  periodStartDate: Date,
  periodEndDate: Date,
  now = new Date(),
): CostSummary {
  const start = periodStartDate.getTime();
  const end = periodEndDate.getTime();
  const daysInPeriod = daysBetween(periodStartDate, periodEndDate);

  const projects = consumption.map((project) => {
    const timeframes = project.periods
      .flatMap((period) => period.consumption)
      .filter((tf) => {
        const t = Date.parse(tf.timeframe_start);
        return t >= start && t < end;
      })
      .sort((a, b) => a.timeframe_start.localeCompare(b.timeframe_start));

    // --- Pass 1: raw per-day gross costs ---
    const dailyMap = new Map<string, Partial<Record<MetricName, number>>>();
    let cumulativePublicTransfer = 0;
    let cumulativeCuHours = 0;
    let branchHours = 0;

    for (const tf of timeframes) {
      const date = tf.timeframe_start.slice(0, 10);
      const byMetric = dailyMap.get(date) ?? {};
      for (const { metric_name, value } of tf.metrics) {
        if (metric_name === 'extra_branches_month') {
          branchHours += value;
          continue;
        }
        let cost = 0;
        if (metric_name === 'compute_unit_seconds') {
          // Apply the free CU-hour allowance progressively.
          const before = cumulativeCuHours;
          cumulativeCuHours += value / 3600;
          const billableNow = Math.max(0, cumulativeCuHours - rates.freeCuHoursPerProject);
          const billableBefore = Math.max(0, before - rates.freeCuHoursPerProject);
          cost = (billableNow - billableBefore) * rates.computePerCuHour;
        } else if (metric_name === 'public_network_transfer_bytes') {
          cumulativePublicTransfer += value;
          cost = rawMetricCost(metric_name, value, rates, {
            cumulativePublicTransferBytes: cumulativePublicTransfer,
          });
        } else {
          cost = rawMetricCost(metric_name, value, rates);
        }
        byMetric[metric_name] = (byMetric[metric_name] ?? 0) + cost;
      }
      dailyMap.set(date, byMetric);
    }

    // --- Pass 2: storage free allowance, applied proportionally over the period ---
    const storageMetrics: MetricName[] = [
      'root_branch_bytes_month',
      'child_branch_bytes_month',
      'instant_restore_bytes_month',
      'snapshot_storage_bytes_month',
    ];
    const storageGross = storageMetrics.reduce(
      (sum, m) => sum + (metricTotal(dailyMap, m) ?? 0),
      0,
    );
    // Free GB → free cost = freeStorageGbPerProject × blended rate ≈ storagePerGbMonth.
    const storageFreeCost = rates.freeStorageGbPerProject * rates.storagePerGbMonth;
    const storageScale =
      storageGross > storageFreeCost ? (storageGross - storageFreeCost) / storageGross : 0;
    if (storageScale < 1) {
      for (const byMetric of dailyMap.values()) {
        for (const m of storageMetrics) {
          if (byMetric[m]) byMetric[m] = (byMetric[m] as number) * storageScale;
        }
      }
    }

    // --- Pass 3: branches ---
    // Metric = branch-HOURS per day. Branch-months = totalHours / 24 / daysInPeriod.
    const accruedBranchMonths = branchHours / 24 / daysInPeriod;
    const billableBranches = Math.max(0, accruedBranchMonths - rates.freeBranchesPerProject);
    const branchCost = billableBranches * rates.extraBranchPerMonth;
    if (branchCost > 0 && timeframes.length > 0) {
      const lastDate = timeframes[timeframes.length - 1].timeframe_start.slice(0, 10);
      const byMetric = dailyMap.get(lastDate) ?? {};
      byMetric.extra_branches_month =
        (byMetric.extra_branches_month ?? 0) + branchCost;
      dailyMap.set(lastDate, byMetric);
    }

    const daily: DailyCost[] = [...dailyMap.entries()].map(([date, byMetric]) => ({
      date,
      cost: Object.values(byMetric).reduce((sum, c) => sum + (c ?? 0), 0),
      byMetric,
    }));

    const byMetric: Partial<Record<MetricName, number>> = {};
    for (const day of daily) {
      for (const [metric, cost] of Object.entries(day.byMetric) as [MetricName, number][]) {
        byMetric[metric] = (byMetric[metric] ?? 0) + cost;
      }
    }
    const total = Object.values(byMetric).reduce((sum, c) => sum + (c ?? 0), 0);

    return {
      projectId: project.project_id,
      daily,
      total,
      byMetric,
      projectedTotal: projectProjectedTotal(total, now),
    };
  });

  return {
    projects,
    orgTotal: projects.reduce((sum, p) => sum + p.total, 0),
    orgProjected: projects.reduce((sum, p) => sum + p.projectedTotal, 0),
  };
}

function metricTotal(
  dailyMap: Map<string, Partial<Record<MetricName, number>>>,
  metric: MetricName,
): number | undefined {
  let total: number | undefined;
  for (const byMetric of dailyMap.values()) {
    const v = byMetric[metric];
    if (v !== undefined) total = (total ?? 0) + v;
  }
  return total;
}

/**
 * Project the month-end total from cost accrued so far.
 * Straight-line: total / elapsed days × days in period.
 */
export function projectProjectedTotal(total: number, now = new Date()): number {
  const start = periodStart(now).getTime();
  const end = periodEnd(now).getTime();
  const totalDays = (end - start) / 86_400_000;
  const elapsedMs = Math.min(Math.max(now.getTime() - start, 1), end - start);
  const elapsedDays = Math.max(elapsedMs / 86_400_000, 0.5); // avoid wild inflation on day 1
  return (total / elapsedDays) * totalDays;
}

export { GB };
