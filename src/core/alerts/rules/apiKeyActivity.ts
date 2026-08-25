import type { AlertRule } from '../types';
import type { AlertRecord } from '../../storage/snapshots';

/**
 * Flags new API keys and usage of an existing key from a new IP address —
 * a possible sign of a leaked credential.
 */
export function createApiKeyActivityRule(): AlertRule {
  return {
    id: 'api-key',
    evaluate({ previous, current, settings }): AlertRecord[] {
      if (!settings.alerts.apiKeyActivity.enabled || !previous) return [];
      const alerts: AlertRecord[] = [];

      const prevKeys = new Map(previous.apiKeys.map((k) => [k.id, k]));
      for (const key of current.apiKeys) {
        const prev = prevKeys.get(key.id);
        if (!prev) {
          alerts.push({
            id: `api-key:new:${key.id}`,
            kind: 'api-key',
            severity: 'warning',
            title: `New API key created: "${key.name}"`,
            detail:
              `Created ${new Date(key.created_at).toLocaleString()}. ` +
              'If you did not create this key, revoke it in the Neon Console immediately.',
            timestamp: new Date().toISOString(),
            read: false,
          });
          continue;
        }
        const newIp = key.last_used_from_addr;
        const oldIp = prev.last_used_from_addr;
        if (newIp && oldIp && newIp !== oldIp) {
          alerts.push({
            id: `api-key:ip:${key.id}:${newIp}`,
            kind: 'api-key',
            severity: 'critical',
            title: `API key "${key.name}" used from a new IP`,
            detail:
              `Used from ${newIp} (previously ${oldIp}). ` +
              'This could indicate a leaked API key — rotate it if unexpected.',
            timestamp: new Date().toISOString(),
            read: false,
          });
        }
      }
      return alerts;
    },
  };
}
