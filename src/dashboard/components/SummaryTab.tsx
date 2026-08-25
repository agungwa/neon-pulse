import { useMemo } from 'react';
import type { MonitorSnapshot } from '../../core/storage/snapshots';
import { periodEnd, periodStart } from '../../core/costService';
import { formatCurrency } from '../../shared/format';
import { METRIC_LABELS } from '../../shared/constants';
import type { MetricName } from '../../core/neonApi/types';

export function SummaryTab({ snapshot }: { snapshot: MonitorSnapshot | null }) {
  const aggregate = useMemo(() => {
    if (!snapshot) return null;
    const byMetric = new Map<MetricName, number>();
    for (const project of snapshot.costs.projects) {
      for (const [metric, cost] of Object.entries(project.byMetric) as [MetricName, number][]) {
        if (cost <= 0) continue;
        byMetric.set(metric, (byMetric.get(metric) ?? 0) + cost);
      }
    }
    return [...byMetric.entries()].sort((a, b) => b[1] - a[1]);
  }, [snapshot]);

  if (!snapshot) return <div className="empty-state">No data yet. Add an API key and refresh.</div>;

  const now = new Date();
  const start = periodStart(now);
  const end = periodEnd(now);
  const daysLeft = Math.ceil((end.getTime() - now.getTime()) / 86_400_000);
  const elapsed = Math.ceil((now.getTime() - start.getTime()) / 86_400_000);

  return (
    <div className="summary-grid">
      <div className="card stat">
        <span className="label">Accrued this period</span>
        <span className="big">{formatCurrency(snapshot.costs.orgTotal)}</span>
        <span className="muted small">
          {elapsed} day{elapsed !== 1 ? 's' : ''} elapsed
        </span>
      </div>
      <div className="card stat">
        <span className="label">Projected month-end</span>
        <span className="big">{formatCurrency(snapshot.costs.orgProjected)}</span>
        <span className="muted small">
          {daysLeft} day{daysLeft !== 1 ? 's' : ''} remaining
        </span>
      </div>
      <div className="card stat">
        <span className="label">Organization</span>
        <span className="medium">{snapshot.orgName}</span>
        <span className="muted small">
          {snapshot.plan} plan · {snapshot.projects.length} projects
        </span>
      </div>

      <div className="card wide">
        <h2>Cost by metric</h2>
        {aggregate!.length === 0 ? (
          <div className="muted">No billable usage recorded this period.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Metric</th>
                <th className="num">Cost</th>
                <th className="num">Share</th>
              </tr>
            </thead>
            <tbody>
              {aggregate!.map(([metric, cost]) => (
                <tr key={metric}>
                  <td>{METRIC_LABELS[metric]}</td>
                  <td className="num">{formatCurrency(cost)}</td>
                  <td className="num muted">
                    {((cost / snapshot.costs.orgTotal) * 100).toFixed(0)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
