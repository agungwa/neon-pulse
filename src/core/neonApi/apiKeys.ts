import type { NeonClient } from './client';
import type { ApiKeyInfo } from './types';

export async function listOrgApiKeys(client: NeonClient, orgId: string): Promise<ApiKeyInfo[]> {
  return client.get<ApiKeyInfo[]>(`/organizations/${orgId}/api_keys`);
}
