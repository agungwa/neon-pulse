/** Response shapes from the Neon API v2 (verified against live responses). */

export interface Organization {
  id: string;
  name: string;
  handle: string;
  plan: 'free' | 'launch' | 'scale' | 'business' | 'enterprise' | string;
  created_at: string;
}

export interface Project {
  id: string;
  name: string;
  org_id: string;
  region_id: string;
  pg_version: number;
  created_at: string;
  updated_at: string;
  /** 0 means compute never suspends (scale-to-zero disabled). */
  default_endpoint_settings?: {
    autoscaling_limit_min_cu?: number;
    autoscaling_limit_max_cu?: number;
    suspend_timeout_seconds?: number;
  };
  /** Seconds of compute activity this billing period (free-plan snapshot metric). */
  active_time?: number;
  cpu_used_sec?: number;
  /** Approximate current storage size in bytes. */
  synthetic_storage_size?: number;
  /** When the current quota/billing period resets. */
  quota_reset_at?: string;
  compute_last_active_at?: string;
}

export type MetricName =
  | 'compute_unit_seconds'
  | 'root_branch_bytes_month'
  | 'child_branch_bytes_month'
  | 'instant_restore_bytes_month'
  | 'snapshot_storage_bytes_month'
  | 'extra_branches_month'
  | 'public_network_transfer_bytes'
  | 'private_network_transfer_bytes';

export interface MetricValue {
  metric_name: MetricName;
  value: number;
}

export interface ConsumptionTimeframe {
  timeframe_start: string;
  timeframe_end: string;
  metrics: MetricValue[];
}

export interface ProjectConsumption {
  project_id: string;
  periods: {
    period_id: string;
    period_plan: string;
    period_start: string;
    consumption: ConsumptionTimeframe[];
  }[];
}

export interface ApiKeyInfo {
  id: number;
  name: string;
  created_at: string;
  created_by?: { id: string; name: string };
  last_used_at?: string;
  last_used_from_addr?: string;
}
