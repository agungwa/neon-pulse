import type { NeonClient } from './client';
import type { Project } from './types';

export async function listProjects(client: NeonClient): Promise<Project[]> {
  const data = await client.get<{ projects: Project[] }>('/projects', { limit: 100 });
  return data.projects;
}
