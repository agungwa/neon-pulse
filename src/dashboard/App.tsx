import { useEffect, useState } from 'react';
import { getSettings } from '../core/storage/settings';
import { useSnapshot } from '../shared/useSnapshot';
import { SummaryTab } from './components/SummaryTab';
import { ProjectsTab } from './components/ProjectsTab';
import { AlertsTab } from './components/AlertsTab';
import { HistoryTab } from './components/HistoryTab';
import { RecommendationsTab } from './components/RecommendationsTab';
import { SettingsTab } from './components/SettingsTab';
import { formatRelativeTime } from '../shared/format';

type Tab = 'summary' | 'projects' | 'history' | 'recommendations' | 'alerts' | 'settings';

export default function App() {
  const [tab, setTab] = useState<Tab>('summary');
  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const { snapshot, refreshing, error, refresh } = useSnapshot();

  useEffect(() => {
    void getSettings().then((s) => setHasKey(Boolean(s.apiKey)));
  }, []);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'summary', label: 'Summary' },
    { id: 'projects', label: 'Projects' },
    { id: 'history', label: 'History' },
    { id: 'recommendations', label: 'Tips' },
    { id: 'alerts', label: 'Alerts' },
    { id: 'settings', label: 'Settings' },
  ];

  return (
    <div className="dashboard">
      <header className="topbar">
        <div className="brand">
          <span className="logo">▮</span> Neon Pulse
        </div>
        <div className="topbar-right">
          {snapshot && (
            <span className="muted small">
              Updated {formatRelativeTime(snapshot.fetchedAt)} · data delayed ~1h
            </span>
          )}
          <button onClick={() => void refresh()} disabled={refreshing}>
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      {error && <div className="error-banner main-error">{error}</div>}

      <nav className="tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={t.id === tab ? 'tab active' : 'tab'}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main>
        {hasKey === false && tab !== 'settings' ? (
          <div className="empty-state">
            No API key configured. <button className="link" onClick={() => setTab('settings')}>Add one in Settings →</button>
          </div>
        ) : (
          <>
            {tab === 'summary' && <SummaryTab snapshot={snapshot} />}
            {tab === 'projects' && <ProjectsTab snapshot={snapshot} />}
            {tab === 'history' && <HistoryTab snapshot={snapshot} />}
            {tab === 'recommendations' && <RecommendationsTab snapshot={snapshot} />}
            {tab === 'alerts' && <AlertsTab />}
            {tab === 'settings' && (
              <SettingsTab onKeyChanged={() => setHasKey(true)} onRefresh={() => void refresh()} />
            )}
          </>
        )}
      </main>
    </div>
  );
}
