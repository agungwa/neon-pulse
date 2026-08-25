import { useCallback, useEffect, useState } from 'react';
import { getSettings } from '../core/storage/settings';
import { getSnapshot, type MonitorSnapshot } from '../core/storage/snapshots';
import { formatCurrency, formatRelativeTime } from '../shared/format';
import { ApiKeyGate } from './components/ApiKeyGate';
import { ProjectList } from './components/ProjectList';
import { RecentAlerts } from './components/RecentAlerts';

export default function App() {
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [snapshot, setSnapshot] = useState<MonitorSnapshot | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const response: { ok: boolean; error?: string } = await chrome.runtime.sendMessage({
        type: 'refresh',
      });
      if (!response?.ok) setError(response?.error ?? 'Refresh failed');
      setSnapshot(await getSnapshot());
    } catch (e) {
      setError(String(e));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const settings = await getSettings();
      setHasKey(Boolean(settings.apiKey));
      setSnapshot(await getSnapshot());
      if (settings.apiKey) void refresh();
    })();
  }, [refresh]);

  if (hasKey === null) return <div className="popup loading">Loading…</div>;
  if (!hasKey) return <ApiKeyGate onSaved={() => setHasKey(true)} />;

  return (
    <div className="popup">
      <header>
        <h1>Neon Billing</h1>
        <button className="ghost" onClick={refresh} disabled={refreshing}>
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </header>

      {error && <div className="error-banner">{error}</div>}

      {snapshot ? (
        <>
          <section className="summary">
            <div className="summary-main">
              <span className="label">This month</span>
              <span className="total">{formatCurrency(snapshot.costs.orgTotal)}</span>
            </div>
            <div className="summary-secondary">
              <span>Projected: {formatCurrency(snapshot.costs.orgProjected)}</span>
              <span className="muted">· {snapshot.plan} plan</span>
            </div>
            <div className="muted small">
              Updated {formatRelativeTime(snapshot.fetchedAt)} · data delayed ~1h
            </div>
          </section>

          <ProjectList snapshot={snapshot} />
          <RecentAlerts />

          <footer>
            <button
              className="primary"
              onClick={() => void chrome.runtime.openOptionsPage()}
            >
              Open Dashboard
            </button>
          </footer>
        </>
      ) : (
        <div className="empty">No data yet — first fetch in progress…</div>
      )}
    </div>
  );
}
