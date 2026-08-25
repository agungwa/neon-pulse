import type { MetricName } from '../core/neonApi/types';

export const ALL_METRICS: MetricName[] = [
  'compute_unit_seconds',
  'root_branch_bytes_month',
  'child_branch_bytes_month',
  'instant_restore_bytes_month',
  'snapshot_storage_bytes_month',
  'extra_branches_month',
  'public_network_transfer_bytes',
  'private_network_transfer_bytes',
];

/** Metrics eligible for usage-spike anomaly detection. */
export const SPIKE_METRICS: MetricName[] = [
  'compute_unit_seconds',
  'public_network_transfer_bytes',
  'root_branch_bytes_month',
  'child_branch_bytes_month',
];

export const METRIC_LABELS: Record<MetricName, string> = {
  compute_unit_seconds: 'Compute',
  root_branch_bytes_month: 'Root branch storage',
  child_branch_bytes_month: 'Child branch storage',
  instant_restore_bytes_month: 'Instant restore storage',
  snapshot_storage_bytes_month: 'Snapshot storage',
  extra_branches_month: 'Extra branches',
  public_network_transfer_bytes: 'Network transfer (public)',
  private_network_transfer_bytes: 'Network transfer (private)',
};

export const GB = 1024 ** 3;
