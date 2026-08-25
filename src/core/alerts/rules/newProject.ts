import type { AlertRule } from '../types';
import type { AlertRecord } from '../../storage/snapshots';

export function createNewProjectRule(): AlertRule {
  return {
    id: 'new-project',
    evaluate({ previous, current, settings }): AlertRecord[] {
      if (!settings.alerts.newProject.enabled || !previous) return [];
      const knownIds = new Set(previous.projects.map((p) => p.id));
      return current.projects
        .filter((p) => !knownIds.has(p.id))
        .map((p) => ({
          id: `new-project:${p.id}`,
          kind: 'new-project' as const,
          severity: 'info' as const,
          title: `New project created: "${p.name}"`,
          detail: `Project ${p.id} in ${p.region_id} appeared since the last check ` +
            `(${new Date(p.created_at).toLocaleString()}).`,
          projectId: p.id,
          timestamp: new Date().toISOString(),
          read: false,
        }));
    },
  };
}
