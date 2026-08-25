import type { MonitorSnapshot } from '../../core/storage/snapshots';
import { formatCurrency, formatBytes } from '../../shared/format';

export function ProjectList({ snapshot }: { snapshot: MonitorSnapshot }) {
  const costsById = new Map(snapshot.costs.projects.map((p) => [p.projectId, p]));
  const sorted = [...snapshot.projects].sort(
    (a, b) => (costsById.get(b.id)?.total ?? 0) - (costsById.get(a.id)?.total ?? 0),
  );

  return (
    <section className="projects">
      <h2>Projects ({sorted.length})</h2>
      {sorted.length === 0 && <div className="muted">No projects found.</div>}
      <ul>
        {sorted.map((project) => {
          const costs = costsById.get(project.id);
          return (
            <li key={project.id}>
              <div className="project-row">
                <span className="project-name" title={project.id}>
                  {project.name}
                </span>
                <span className="project-cost">{formatCurrency(costs?.total ?? 0)}</span>
              </div>
              <div className="muted small">
                {formatBytes(project.synthetic_storage_size ?? 0)} storage · proj.{' '}
                {formatCurrency(costs?.projectedTotal ?? 0)}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
