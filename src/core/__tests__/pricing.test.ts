import { describe, expect, it } from 'vitest';
import { rawMetricCost, PLAN_RATES, type PlanRates } from '../pricing';
import { GB } from '../../shared/constants';

const rates = PLAN_RATES.launch;

describe('rawMetricCost', () => {
  it('converts compute seconds to CU-hours at the plan rate', () => {
    expect(rawMetricCost('compute_unit_seconds', 3600, rates)).toBeCloseTo(0.106, 6);
    expect(rawMetricCost('compute_unit_seconds', 0, rates)).toBe(0);
  });

  it('charges storage byte-months per GB-month', () => {
    expect(rawMetricCost('root_branch_bytes_month', GB, rates)).toBeCloseTo(0.35, 6);
    expect(rawMetricCost('child_branch_bytes_month', 2 * GB, rates)).toBeCloseTo(0.7, 6);
  });

  it('charges snapshots and instant restore at their own rates', () => {
    expect(rawMetricCost('snapshot_storage_bytes_month', GB, rates)).toBeCloseTo(0.09, 6);
    expect(rawMetricCost('instant_restore_bytes_month', GB, rates)).toBeCloseTo(0.2, 6);
  });

  it('applies the free network allowance on the cumulative total', () => {
    // 600 GB cumulative with 500 GB free → 100 GB × $0.10
    expect(rawMetricCost('public_network_transfer_bytes', 600 * GB, rates)).toBeCloseTo(10, 6);
    // Below the allowance → free
    expect(rawMetricCost('public_network_transfer_bytes', 100 * GB, rates)).toBeCloseTo(0, 6);
    // Crossing the allowance: 450 GB so far, +100 GB today → 50 GB charged
    expect(
      rawMetricCost('public_network_transfer_bytes', 100 * GB, rates, {
        cumulativePublicTransferBytes: 550 * GB,
      }),
    ).toBeCloseTo(5, 6);
  });

  it('treats private transfer as free and defers branch math to the project level', () => {
    expect(rawMetricCost('private_network_transfer_bytes', 10 * GB, rates)).toBe(0);
    expect(rawMetricCost('extra_branches_month', 743, rates)).toBe(0);
  });
});

describe('PLAN_RATES defaults', () => {
  it('matches the Launch plan as billed (validated against invoices)', () => {
    // This org's Launch plan removed free compute/storage limits.
    expect(rates.freeCuHoursPerProject).toBe(0);
    expect(rates.freeStorageGbPerProject).toBe(0);
    expect(rates.freeBranchesPerProject).toBe(10);
    expect(rates.networkFreeGb).toBe(500);
  });

  it('Scale charges more for compute but includes more branches', () => {
    const scale: PlanRates = PLAN_RATES.scale;
    expect(scale.computePerCuHour).toBeGreaterThan(rates.computePerCuHour);
    expect(scale.freeBranchesPerProject).toBeGreaterThan(rates.freeBranchesPerProject);
  });
});
