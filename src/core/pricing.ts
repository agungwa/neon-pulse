/**
 * Cost calculation based on Neon usage-based pricing.
 * Ref: https://neon.com/pricing + https://neon.com/docs/introduction/usage-calculations
 *
 * API metric semantics (validated against the billing console + invoices, Aug 2026):
 * - compute_unit_seconds: CU-seconds per day. Monthly = sum of dailies. Billed in full —
 *   this Launch plan has NO free compute hours ("free limits are removed").
 * - *_bytes_month: byte-months accrued that day. Monthly aggregate ≈ average bytes.
 *   Billed in full — no free storage tier on this plan.
 * - extra_branches_month: branch-HOURS that day (child branches × 24). Branch count =
 *   monthly total ÷ 24 ÷ days-in-month; first `freeBranchesPerProject` are free.
 * - *_network_transfer_bytes: bytes transferred that day; 500 GB/mo free per project.
 */

import type { MetricName } from './neonApi/types';
import { GB } from '../shared/constants';

export interface PlanRates {
  /** $ per compute-unit-hour. Launch: 0.106, Scale: 0.222 */
  computePerCuHour: number;
  /** Free compute allowance per project per month, in CU-hours. */
  freeCuHoursPerProject: number;
  /** $ per GB-month of root/child branch storage. */
  storagePerGbMonth: number;
  /** Free storage allowance per project, in GB. */
  freeStorageGbPerProject: number;
  /** $ per GB-month of instant restore storage. */
  instantRestorePerGbMonth: number;
  /** $ per GB-month of snapshot storage. */
  snapshotPerGbMonth: number;
  /** $ per GB of public network transfer beyond the free allowance. */
  networkPerGb: number;
  /** Free public transfer allowance in GB per project per month. */
  networkFreeGb: number;
  /** $ per extra branch-month. */
  extraBranchPerMonth: number;
  /** Free child branches per project. */
  freeBranchesPerProject: number;
}

export const PLAN_RATES: Record<'launch' | 'scale', PlanRates> = {
  launch: {
    computePerCuHour: 0.106,
    freeCuHoursPerProject: 0,
    storagePerGbMonth: 0.35,
    freeStorageGbPerProject: 0,
    instantRestorePerGbMonth: 0.2,
    snapshotPerGbMonth: 0.09,
    networkPerGb: 0.1,
    networkFreeGb: 500,
    extraBranchPerMonth: 1.5,
    freeBranchesPerProject: 10,
  },
  scale: {
    computePerCuHour: 0.222,
    freeCuHoursPerProject: 0,
    storagePerGbMonth: 0.35,
    freeStorageGbPerProject: 0,
    instantRestorePerGbMonth: 0.2,
    snapshotPerGbMonth: 0.09,
    networkPerGb: 0.1,
    networkFreeGb: 500,
    extraBranchPerMonth: 1.5,
    freeBranchesPerProject: 25,
  },
};

/** Raw (pre-allowance) monthly cost of one metric value, in billing units. */
export function rawMetricCost(
  metric: MetricName,
  value: number,
  rates: PlanRates,
  context: MetricCostContext = {},
): number {
  switch (metric) {
    case 'compute_unit_seconds':
      return (value / 3600) * rates.computePerCuHour;
    case 'root_branch_bytes_month':
    case 'child_branch_bytes_month':
      return (value / GB) * rates.storagePerGbMonth;
    case 'instant_restore_bytes_month':
      return (value / GB) * rates.instantRestorePerGbMonth;
    case 'snapshot_storage_bytes_month':
      return (value / GB) * rates.snapshotPerGbMonth;
    case 'public_network_transfer_bytes': {
      // Marginal cost with the free allowance applied on the cumulative total.
      const cumulativeGb = (context.cumulativePublicTransferBytes ?? value) / GB;
      const cumulativeCost = Math.max(0, cumulativeGb - rates.networkFreeGb) * rates.networkPerGb;
      const prevGb = Math.max(0, (context.cumulativePublicTransferBytes ?? value) - value) / GB;
      const prevCost = Math.max(0, prevGb - rates.networkFreeGb) * rates.networkPerGb;
      return cumulativeCost - prevCost;
    }
    case 'private_network_transfer_bytes':
      return 0; // Free on Launch; nominal on Scale and negligible at monitor precision
    case 'extra_branches_month':
      // value = branch-DAYS for the day; convert to branch-months (days → fraction of month).
      return 0; // handled at project level (needs daysInPeriod)
    default:
      return 0;
  }
}

export interface MetricCostContext {
  /** Cumulative public transfer bytes this billing period for the same project. */
  cumulativePublicTransferBytes?: number;
}
