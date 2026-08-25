import type { AlertRecord } from '../storage/snapshots';

export interface AlertRuleContext {
  /** Snapshot from the previous poll (null on first run). */
  previous: import('../storage/snapshots').MonitorSnapshot | null;
  /** Snapshot from this poll. */
  current: import('../storage/snapshots').MonitorSnapshot;
  settings: import('../storage/settings').Settings;
}

export interface AlertRule {
  id: string;
  evaluate(context: AlertRuleContext): AlertRecord[];
}
