import { describe, expect, it } from 'vitest';
import {
  computeProjectCosts,
  periodStart,
  periodEnd,
  projectProjectedTotal,
} from '../costService';
import { PLAN_RATES, type PlanRates } from '../pricing';
import type { ProjectConsumption, MetricName } from '../neonApi/types';

/** Rates with all free allowances zeroed out, to test gross math. */
const noAllowance: PlanRates = {
  ...PLAN_RATES.launch,
  freeCuHoursPerProject: 0,
  freeStorageGbPerProject: 0,
  freeBranchesPerProject: 0,
  networkFreeGb: 0,
};

function fixedNow(): Date {
  return new Date('2026-08-15T12:00:00Z');
}

function fixture(metrics: Partial<Record<MetricName, number>>[]): ProjectConsumption[] {
  return [
    {
      project_id: 'p1',
      periods: [
        {
          period_id: 'period-1',
          period_plan: 'launch',
          period_start: '2026-08-01T00:00:00Z',
          consumption: metrics.map((m, i) => ({
            timeframe_start: `2026-08-${String(i + 1).padStart(2, '0')}T00:00:00Z`,
            timeframe_end: `2026-08-${String(i + 2).padStart(2, '0')}T00:00:00Z`,
            metrics: Object.entries(m).map(([metric_name, value]) => ({
              metric_name: metric_name as MetricName,
              value: value as number,
            })),
          })),
        },
      ],
    },
  ];
}

describe('period bounds', () => {
  it('returns calendar-month UTC boundaries', () => {
    expect(periodStart(fixedNow()).toISOString()).toBe('2026-08-01T00:00:00.000Z');
    expect(periodEnd(fixedNow()).toISOString()).toBe('2026-09-01T00:00:00.000Z');
  });
});

describe('computeProjectCosts — gross math (no allowances)', () => {
  const summary = computeProjectCosts(
    fixture([{ compute_unit_seconds: 3600 }, { compute_unit_seconds: 7200 }]),
    noAllowance,
    fixedNow(),
  );

  it('sums the current period into daily series and totals', () => {
    const p1 = summary.projects.find((p) => p.projectId === 'p1')!;
    expect(p1.daily).toHaveLength(2);
    expect(p1.total).toBeCloseTo(0.106 * 3, 6);
    expect(p1.daily[0].cost).toBeCloseTo(0.106, 6);
    expect(p1.daily[1].cost).toBeCloseTo(0.212, 6);
    expect(summary.orgTotal).toBeCloseTo(0.318, 6);
  });
});

describe('computeProjectCosts — allowances', () => {
  it('frees the first N CU-hours progressively across days', () => {
    // Day 1: 90h (all free, cum 90 < 100), Day 2: 90h → 10h free + 80h billable,
    // Day 3: 50h all billable. Total billable = 130h.
    const summary = computeProjectCosts(
      fixture([
        { compute_unit_seconds: 90 * 3600 },
        { compute_unit_seconds: 90 * 3600 },
        { compute_unit_seconds: 50 * 3600 },
      ]),
      { ...PLAN_RATES.launch, freeCuHoursPerProject: 100 },
      fixedNow(),
    );
    const p1 = summary.projects[0];
    expect(p1.daily[0].cost).toBeCloseTo(0, 6);
    expect(p1.daily[1].cost).toBeCloseTo(80 * 0.106, 6);
    expect(p1.daily[2].cost).toBeCloseTo(50 * 0.106, 6);
    expect(p1.total).toBeCloseTo(130 * 0.106, 6);
  });

  it('converts branch-hours to branch-months and subtracts the free allowance', () => {
    // Metric = branch-hours/day. 336/day = 14 branches; 10 free → 4 × $1.50.
    const branchHours = Array.from({ length: 31 }, () => ({ extra_branches_month: 336 }));
    const summary = computeProjectCosts(
      fixture(branchHours),
      { ...PLAN_RATES.launch, freeCuHoursPerProject: 0 },
      fixedNow(),
    );
    expect(summary.projects[0].total).toBeCloseTo(4 * 1.5, 4);
  });

  it('charges nothing when branches are within the free allowance', () => {
    // 24 branch-hours/day = 1 branch → free on Launch (10 included)
    const branchHours = Array.from({ length: 31 }, () => ({ extra_branches_month: 24 }));
    const summary = computeProjectCosts(
      fixture(branchHours),
      PLAN_RATES.launch,
      fixedNow(),
    );
    expect(summary.projects[0].total).toBeCloseTo(0, 6);
  });

  it('supports a storage free allowance when configured (custom rates)', () => {
    // 4 GB-mo accrued → (4 - 0.5) × 0.35
    const summary = computeProjectCosts(
      fixture([{ root_branch_bytes_month: 4 * 1024 ** 3 }]),
      { ...PLAN_RATES.launch, freeStorageGbPerProject: 0.5 },
      fixedNow(),
    );
    expect(summary.projects[0].total).toBeCloseTo(3.5 * 0.35, 4);
  });

  it('bills storage in full by default (no free tier on this plan)', () => {
    const summary = computeProjectCosts(
      fixture([{ root_branch_bytes_month: 0.2 * 1024 ** 3 }]),
      PLAN_RATES.launch,
      fixedNow(),
    );
    expect(summary.projects[0].total).toBeCloseTo(0.2 * 0.35, 6);
  });
});

describe('projectProjectedTotal', () => {
  it('straight-line projects to month end', () => {
    // Aug 15 12:00 = 14.5 elapsed days of 31 → factor 31/14.5
    expect(projectProjectedTotal(14.5, fixedNow())).toBeCloseTo(31, 4);
  });

  it('floors elapsed time on day 1 to avoid inflation', () => {
    const early = new Date('2026-08-01T00:05:00Z');
    expect(projectProjectedTotal(1, early)).toBeLessThanOrEqual(62);
  });
});
