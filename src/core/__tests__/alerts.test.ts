import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detectSpikes } from '../alerts/rules/usageSpike';
import { createAlertEngine } from '../alerts/engine';
import type { ProjectConsumption } from '../neonApi/types';
import type { Settings } from '../storage/settings';
import { DEFAULT_SETTINGS } from '../storage/settings';
import type { MonitorSnapshot } from '../storage/snapshots';

function daysOfCompute(values: number[]): ProjectConsumption[] {
  return [{
    project_id: 'p1',
    periods: [
      {
        period_id: 'period',
        period_plan: 'launch',
        period_start: '2026-08-01T00:00:00Z',
        consumption: values.map((value, i) => ({
          timeframe_start: `2026-08-1${i}T00:00:00Z`,
          timeframe_end: `2026-08-1${i + 1}T00:00:00Z`,
          metrics: [{ metric_name: 'compute_unit_seconds' as const, value }],
        })),
      },
    ],
  }];
}

describe('detectSpikes', () => {
  it('flags the last day when it exceeds the baseline multiplier', () => {
    // 7 flat days then a 10x day
    const consumption = daysOfCompute([100, 100, 100, 100, 100, 100, 100, 1000]);
    const spikes = detectSpikes(consumption, 'p1', 3);
    expect(spikes).toHaveLength(1);
    expect(spikes[0].metric).toBe('compute_unit_seconds');
    expect(spikes[0].ratio).toBeCloseTo(10, 1);
  });

  it('does not flag steady usage', () => {
    const consumption = daysOfCompute([100, 110, 95, 105, 100, 115, 90, 108]);
    expect(detectSpikes(consumption, 'p1', 3)).toHaveLength(0);
  });

  it('ignores a zero baseline', () => {
    const consumption = daysOfCompute([0, 0, 0, 0, 0, 0, 0, 500]);
    expect(detectSpikes(consumption, 'p1', 3)).toHaveLength(0);
  });
});

function snapshotWith(consumption: ProjectConsumption[]): MonitorSnapshot {
  return {
    fetchedAt: new Date().toISOString(),
    orgId: 'org-1',
    orgName: 'Test Org',
    plan: 'launch',
    projects: consumption.map((c) => ({
      id: c.project_id,
      name: c.project_id,
      org_id: 'org-1',
      region_id: 'aws-ap-southeast-1',
      pg_version: 18,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    })),
    consumption,
    apiKeys: [
      { id: 1, name: 'key-1', created_at: '2026-01-01T00:00:00Z', last_used_from_addr: '1.1.1.1' },
    ],
    costs: { projects: [], orgTotal: 0, orgProjected: 0 },
  };
}

describe('alert engine', () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it('dedupes identical alerts across polls', async () => {
    const stored: Record<string, unknown> = {};
    const listeners: Array<(changes: Record<string, { newValue: unknown }>, area: string) => void> =
      [];
    const chromeStub = {
      storage: {
        local: {
          get: async (key: string) => (key in stored ? { [key]: stored[key] } : {}),
          set: async (obj: Record<string, unknown>) => Object.assign(stored, obj),
        },
        onChanged: {
          addListener: (l: () => void) => listeners.push(l),
          removeListener: () => {},
        },
      },
    };
    vi.stubGlobal('chrome', chromeStub);

    const settings: Settings = structuredClone(DEFAULT_SETTINGS);
    const consumption = daysOfCompute([100, 100, 100, 100, 100, 100, 100, 1000]);
    const previous = snapshotWith(consumption);
    const current = snapshotWith(consumption);

    const engine = createAlertEngine();
    const first = await engine.run({ previous, current, settings });
    expect(first).toHaveLength(1);

    const second = await engine.run({ previous: current, current, settings });
    expect(second).toHaveLength(0); // same-day spike is not re-fired

    vi.unstubAllGlobals();
  });
});
