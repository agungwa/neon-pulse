import { useMemo, useState } from 'react';
import {
  Chart as ChartJS,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import type { MonitorSnapshot } from '../../core/storage/snapshots';
import type { ProjectCosts } from '../../core/costService';
import { formatCurrency, formatDate } from '../../shared/format';
import { METRIC_LABELS } from '../../shared/constants';
import type { MetricName } from '../../core/neonApi/types';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

export function ProjectsTab({ snapshot }: { snapshot: MonitorSnapshot | null }) {
  const projects = useMemo(() => {
    if (!snapshot) return [];
    return [...snapshot.projects].sort(
      (a, b) =>
        (snapshot.costs.projects.find((p) => p.projectId === b.id)?.total ?? 0) -
        (snapshot.costs.projects.find((p) => p.projectId === a.id)?.total ?? 0),
    );
  }, [snapshot]);

  if (!snapshot) return <div className="empty-state">No data yet.</div>;
  if (projects.length === 0) return <div className="empty-state">No projects found.</div>;

  return (
    <div className="project-cards">
      {projects.map((project) => {
        const costs = snapshot.costs.projects.find((p) => p.projectId === project.id);
        return (
          <ProjectCard
            key={project.id}
            name={project.name}
            id={project.id}
            region={project.region_id}
            costs={costs}
          />
        );
      })}
    </div>
  );
}

function ProjectCard({
  name,
  id,
  region,
  costs,
}: {
  name: string;
  id: string;
  region: string;
  costs?: ProjectCosts;
}) {
  const [expanded, setExpanded] = useState(false);
  const daily = costs?.daily ?? [];
  const metricRows = Object.entries(costs?.byMetric ?? {}) as [MetricName, number][];

  return (
    <div className="card project-card">
      <div className="project-head" onClick={() => setExpanded((v) => !v)}>
        <div>
          <span className="project-name">{name}</span>
          <span className="muted small">
            {' '}
            {region} · {id}
          </span>
        </div>
        <div className="project-totals">
          <span className="big">{formatCurrency(costs?.total ?? 0)}</span>
          <span className="muted small">proj. {formatCurrency(costs?.projectedTotal ?? 0)}</span>
        </div>
      </div>

      {expanded && (
        <div className="project-detail">
          <div className="chart-wrap">
            <Bar
              data={{
                labels: daily.map((d) => formatDate(d.date)),
                datasets: [
                  {
                    label: 'Daily cost',
                    data: daily.map((d) => d.cost),
                    backgroundColor: '#00e599',
                    borderRadius: 3,
                  },
                ],
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  tooltip: {
                    callbacks: {
                      label: (item) => formatCurrency(item.parsed.y ?? 0),
                    },
                  },
                },
                scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
              }}
            />
          </div>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th className="num">Cost</th>
              </tr>
            </thead>
            <tbody>
              {[...daily].reverse().map((d) => (
                <tr key={d.date}>
                  <td>{formatDate(d.date)}</td>
                  <td className="num">{formatCurrency(d.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>Metric breakdown</h3>
          <table>
            <tbody>
              {metricRows.length === 0 && (
                <tr>
                  <td className="muted">No billable usage this period.</td>
                </tr>
              )}
              {metricRows.map(([metric, cost]) => (
                <tr key={metric}>
                  <td>{METRIC_LABELS[metric]}</td>
                  <td className="num">{formatCurrency(cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
