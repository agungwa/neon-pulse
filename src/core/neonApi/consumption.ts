import type { NeonClient } from './client';
import type { MetricName, ProjectConsumption } from './types';
import { ALL_METRICS } from '../../shared/constants';

export interface ConsumptionQuery {
  orgId: string;
  from: string; // ISO date, e.g. 2026-08-01T00:00:00Z
  to: string;
  granularity?: 'daily' | 'monthly';
  metrics?: MetricName[];
  projectIds?: string[];
}

export async function getProjectConsumption(
  client: NeonClient,
  query: ConsumptionQuery,
): Promise<ProjectConsumption[]> {
  const data = await client.get<{ projects: ProjectConsumption[] }>(
    '/consumption_history/v2/projects',
    {
      org_id: query.orgId,
      from: query.from,
      to: query.to,
      granularity: query.granularity ?? 'daily',
      metrics: (query.metrics ?? ALL_METRICS).join(','),
      project_ids: query.projectIds?.join(','),
      limit: 100,
    },
  );
  return data.projects;
}
