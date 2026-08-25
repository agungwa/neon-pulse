import { useEffect, useState } from 'react';
import { getAlerts, markAllAlertsRead, type AlertRecord } from '../../core/storage/snapshots';
import { formatRelativeTime } from '../../shared/format';

const SEVERITY_CLASS: Record<AlertRecord['severity'], string> = {
  info: 'sev-info',
  warning: 'sev-warning',
  critical: 'sev-critical',
};

export function RecentAlerts() {
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);

  useEffect(() => {
    const load = () => void getAlerts().then(setAlerts);
    load();
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && 'alerts' in changes) load();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  // Opening the popup counts as seeing recent alerts.
  useEffect(() => {
    if (alerts.some((a) => !a.read)) void markAllAlertsRead();
  }, [alerts]);

  const recent = alerts.slice(0, 4);

  return (
    <section className="alerts">
      <h2>Alerts</h2>
      {recent.length === 0 ? (
        <div className="muted">No suspicious activity detected.</div>
      ) : (
        <ul>
          {recent.map((alert) => (
            <li key={alert.id} className={SEVERITY_CLASS[alert.severity]}>
              <div className="alert-title">{alert.title}</div>
              <div className="muted small">
                {formatRelativeTime(alert.timestamp)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
