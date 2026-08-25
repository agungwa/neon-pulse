import { useEffect, useState } from 'react';
import {
  DEFAULT_SETTINGS,
  effectiveRates,
  getSettings,
  saveSettings,
  type Settings,
} from '../../core/storage/settings';
import { PLAN_RATES } from '../../core/pricing';
import {
  getManualInvoices,
  saveManualInvoices,
  type ManualInvoices,
} from '../../core/storage/history';

export function SettingsTab({
  onKeyChanged,
  onRefresh,
}: {
  onKeyChanged: () => void;
  onRefresh: () => void;
}) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [invoices, setInvoices] = useState<ManualInvoices>({});
  const [status, setStatus] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    void getSettings().then(setSettings);
    void getManualInvoices().then(setInvoices);
  }, []);

  if (!settings) return <div className="empty-state">Loading…</div>;

  const patch = (p: Partial<Settings>) => setSettings((s) => (s ? { ...s, ...p } : s));

  const save = async () => {
    await saveSettings(settings);
    setStatus('Saved');
    setTimeout(() => setStatus(null), 2000);
  };

  const saveAndRefresh = async () => {
    await saveSettings(settings);
    onKeyChanged();
    setStatus('Saved — refreshing…');
    onRefresh();
    setTimeout(() => setStatus(null), 2000);
  };

  const rates = effectiveRates(settings);

  return (
    <div className="settings">
      <section className="card">
        <h2>API key</h2>
        <div className="field-row">
          <input
            type={showKey ? 'text' : 'password'}
            placeholder="napi_…"
            value={settings.apiKey}
            onChange={(e) => patch({ apiKey: e.target.value.trim() })}
          />
          <button onClick={() => setShowKey((v) => !v)}>{showKey ? 'Hide' : 'Show'}</button>
          <button className="primary" onClick={() => void saveAndRefresh()}>
            Save &amp; test
          </button>
        </div>
        <p className="muted small">
          Stored only in this browser via chrome.storage.local — Chrome extensions have no secure
          enclave. The key is sent exclusively to console.neon.tech and never logged. Create keys in
          the Neon Console under Account → API keys.
        </p>
      </section>

      <section className="card">
        <h2>Plan &amp; rates</h2>
        <div className="field-row">
          <label>
            Plan
            <select
              value={settings.plan}
              onChange={(e) => patch({ plan: e.target.value as Settings['plan'] })}
            >
              <option value="launch">Launch</option>
              <option value="scale">Scale</option>
            </select>
          </label>
          <label>
            Compute $/CU-hr
            <input
              type="number"
              step="0.001"
              value={rates.computePerCuHour}
              onChange={(e) =>
                patch({ customRates: { ...rates, computePerCuHour: Number(e.target.value) } })
              }
            />
          </label>
          <label>
            Storage $/GB-mo
            <input
              type="number"
              step="0.01"
              value={rates.storagePerGbMonth}
              onChange={(e) =>
                patch({ customRates: { ...rates, storagePerGbMonth: Number(e.target.value) } })
              }
            />
          </label>
          <label>
            Transfer $/GB
            <input
              type="number"
              step="0.01"
              value={rates.networkPerGb}
              onChange={(e) =>
                patch({ customRates: { ...rates, networkPerGb: Number(e.target.value) } })
              }
            />
          </label>
        </div>
        <button
          className="link"
          onClick={() => patch({ customRates: null, plan: DEFAULT_SETTINGS.plan })}
        >
          Reset to plan defaults ({DEFAULT_SETTINGS.plan})
        </button>
      </section>

      <section className="card">
        <h2>Polling</h2>
        <div className="field-row">
          <label>
            Refresh interval (minutes)
            <input
              type="number"
              min={5}
              max={120}
              value={settings.pollIntervalMinutes}
              onChange={(e) =>
                patch({ pollIntervalMinutes: Math.min(120, Math.max(5, Number(e.target.value) || 30)) })
              }
            />
          </label>
        </div>
      </section>

      <section className="card">
        <h2>Alerts</h2>

        <div className="alert-setting">
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.alerts.usageSpike.enabled}
              onChange={(e) =>
                patch({
                  alerts: {
                    ...settings.alerts,
                    usageSpike: {
                      ...settings.alerts.usageSpike,
                      enabled: e.target.checked,
                    },
                  },
                })
              }
            />
            Usage spikes
          </label>
          <label className="inline">
            Spike threshold (× of 7-day average)
            <input
              type="number"
              min={1.5}
              step={0.5}
              disabled={!settings.alerts.usageSpike.enabled}
              value={settings.alerts.usageSpike.spikeThresholdMultiplier}
              onChange={(e) =>
                patch({
                  alerts: {
                    ...settings.alerts,
                    usageSpike: {
                      ...settings.alerts.usageSpike,
                      spikeThresholdMultiplier: Number(e.target.value) || 3,
                    },
                  },
                })
              }
            />
          </label>
        </div>

        <div className="alert-setting">
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.alerts.newProject.enabled}
              onChange={(e) =>
                patch({
                  alerts: {
                    ...settings.alerts,
                    newProject: { enabled: e.target.checked },
                  },
                })
              }
            />
            New project created
          </label>
        </div>

        <div className="alert-setting">
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.alerts.apiKeyActivity.enabled}
              onChange={(e) =>
                patch({
                  alerts: {
                    ...settings.alerts,
                    apiKeyActivity: { enabled: e.target.checked },
                  },
                })
              }
            />
            API key activity (new keys / new IPs — possible credential leak)
          </label>
        </div>

        <div className="alert-setting">
          <label className="switch">
            <input
              type="checkbox"
              checked={settings.alerts.budget.enabled}
              onChange={(e) =>
                patch({
                  alerts: {
                    ...settings.alerts,
                    budget: { ...settings.alerts.budget, enabled: e.target.checked },
                  },
                })
              }
            />
            Projected spend exceeds budget
          </label>
          <label className="inline">
            Monthly budget (USD)
            <input
              type="number"
              min={1}
              step={1}
              disabled={!settings.alerts.budget.enabled}
              value={settings.alerts.budget.budgetLimitUsd}
              onChange={(e) =>
                patch({
                  alerts: {
                    ...settings.alerts,
                    budget: {
                      ...settings.alerts.budget,
                      budgetLimitUsd: Number(e.target.value) || 50,
                    },
                  },
                })
              }
            />
          </label>
        </div>
      </section>

      <section className="card">
        <h2>Historical invoices</h2>
        <p className="muted small">
          The Neon API only serves the last two billing periods. Enter past invoice totals (from
          the billing console — an invoice issued on the 1st covers the previous month) to see
          full history in the History tab.
        </p>
        <div className="invoice-grid">
          {Object.entries(invoices)
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([month, amount]) => (
              <label key={month} className="inline">
                {month}
                <input
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) =>
                    setInvoices((inv) => ({
                      ...inv,
                      [month]: Number(e.target.value) || 0,
                    }))
                  }
                />
              </label>
            ))}
        </div>
        <div className="field-row">
          <button
            onClick={() => {
              const next = new Date();
              next.setUTCMonth(next.getUTCMonth() - 1);
              // Latest seeded/known month + 1
              const months = Object.keys(invoices).sort();
              const last = months[months.length - 1];
              const d = last ? new Date(last + '-01T00:00:00Z') : next;
              d.setUTCMonth(d.getUTCMonth() + 1);
              setInvoices((inv) => ({ ...inv, [d.toISOString().slice(0, 7)]: 0 }));
            }}
          >
            Add month
          </button>
          <button className="primary" onClick={() => void saveManualInvoices(invoices)}>
            Save invoices
          </button>
        </div>
      </section>

      <div className="save-row">
        <button className="primary" onClick={() => void save()}>
          Save settings
        </button>
        {status && <span className="muted">{status}</span>}
      </div>
      <p className="muted small">
        Default rates: Launch ${PLAN_RATES.launch.computePerCuHour}/CU-hr compute, $
        {PLAN_RATES.launch.storagePerGbMonth}/GB-mo storage, ${PLAN_RATES.launch.networkPerGb}/GB
        transfer.
      </p>
    </div>
  );
}
