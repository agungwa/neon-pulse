import type { NeonClient } from './client';
import type { Organization } from './types';

export async function listOrganizations(client: NeonClient): Promise<Organization[]> {
  const data = await client.get<{ organizations: Organization[] }>('/users/me/organizations');
  return data.organizations;
}

export async function getPrimaryOrganization(client: NeonClient): Promise<Organization> {
  const orgs = await listOrganizations(client);
  if (orgs.length === 0) throw new Error('No organizations found for this API key');
  return orgs[0];
}
