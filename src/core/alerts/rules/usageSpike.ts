import type { AlertRule, AlertRuleContext } from '../types';
import type { AlertRecord } from '../../storage/snapshots';
import type { MetricName } from '../../neonApi/types';
import { METRIC_LABELS, SPIKE_METRICS } from '../../../shared/constants';
import { formatBytes, formatCuHours } from '../../../shared/format';

/** Extract per-day values for one metric from a project's consumption. */
function dailyValues(
  consumption: import('../../neonApi/types').ProjectConsumption[],
  projectId: string,
  metric: MetricName,
): { date: string; value: number }[] {
  const project = consumption.find((p) => p.project_id === projectId);
  if (!project) return [];
  return project.periods
    .flatMap((period) => period.consumption)
    .map((tf) => ({
      date: tf.timeframe_start.slice(0, 10),
      value: tf.metrics.find((m) => m.metric_name === metric)?.value ?? 0,
    }))
    .filter((d) => d.value > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function formatMetricValue(metric: MetricName, value: number): string {
  if (metric === 'compute_unit_seconds') return formatCuHours(value);
  return formatBytes(value);
}

export interface SpikeResult {
  metric: MetricName;
  value: number;
  baseline: number;
  ratio: number;
}

/**
 * Compare the last full day against the mean of the prior 7 days.
 * A spike is when value > thresholdMultiplier × baseline (and baseline > 0).
 */
export function detectSpikes(
  consumption: import('../../neonApi/types').ProjectConsumption[],
  projectId: string,
  thresholdMultiplier: number,
): SpikeResult[] {
  const spikes: SpikeResult[] = [];
  for (const metric of SPIKE_METRICS) {
    const days = dailyValues(consumption, projectId, metric);
    if (days.length < 2) continue;
    const last = days[days.length - 1];
    const baselineDays = days.slice(-8, -1); // 7 days before the last
    if (baselineDays.length === 0) continue;
    const baseline = baselineDays.reduce((sum, d) => sum + d.value, 0) / baselineDays.length;
    if (baseline <= 0) continue;
    const ratio = last.value / baseline;
    if (ratio > thresholdMultiplier) {
      spikes.push({ metric, value: last.value, baseline, ratio });
    }
  }
  return spikes;
}

export function createUsageSpikeRule(): AlertRule {
  return {
    id: 'usage-spike',
    evaluate(context: AlertRuleContext): AlertRecord[] {
      const { current, settings } = context;
      if (!settings.alerts.usageSpike.enabled) return [];
      const multiplier = settings.alerts.usageSpike.spikeThresholdMultiplier;
      const alerts: AlertRecord[] = [];
      const today = new Date().toISOString().slice(0, 10);
      for (const project of current.projects) {
        const spikes = detectSpikes(current.consumption, project.id, multiplier);
        for (const spike of spikes) {
          alerts.push({
            // Include the date so the same spike fires once per day, not once ever.
            id: `usage-spike:${project.id}:${spike.metric}:${today}`,
            kind: 'usage-spike',
            severity: 'warning',
            title: `${METRIC_LABELS[spike.metric]} spike in "${project.name}"`,
            detail:
              `${formatMetricValue(spike.metric, spike.value)} vs 7-day average of ` +
              `${formatMetricValue(spike.metric, spike.baseline)} (${spike.ratio.toFixed(1)}×)`,
            projectId: project.id,
            timestamp: new Date().toISOString(),
            read: false,
          });
        }
      }
      return alerts;
    },
  };
}

