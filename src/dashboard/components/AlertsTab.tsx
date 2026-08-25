import { useEffect, useState } from 'react';
import {
  clearAlerts,
  getAlerts,
  markAllAlertsRead,
  type AlertRecord,
} from '../../core/storage/snapshots';
import { formatRelativeTime } from '../../shared/format';

const SEVERITY_CLASS: Record<AlertRecord['severity'], string> = {
  info: 'sev-info',
  warning: 'sev-warning',
  critical: 'sev-critical',
};

const SEVERITY_LABEL: Record<AlertRecord['severity'], string> = {
  info: 'Info',
  warning: 'Warning',
  critical: 'Critical',
};

export function AlertsTab() {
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

  return (
    <div className="alerts-page">
      <div className="page-actions">
        <button onClick={() => void markAllAlertsRead()}>Mark all read</button>
        <button className="danger" onClick={() => void clearAlerts()}>
          Clear all
        </button>
      </div>

      {alerts.length === 0 ? (
        <div className="empty-state">No alerts. Nothing suspicious detected so far.</div>
      ) : (
        <ul className="alert-list">
          {alerts.map((alert) => (
            <li key={alert.id} className={`${SEVERITY_CLASS[alert.severity]} ${alert.read ? 'read' : 'unread'}`}>
              <div className="alert-head">
                <span className={`pill ${SEVERITY_CLASS[alert.severity]}`}>
                  {SEVERITY_LABEL[alert.severity]}
                </span>
                <span className="alert-title">{alert.title}</span>
                <span className="muted small">{formatRelativeTime(alert.timestamp)}</span>
              </div>
              <div className="alert-detail">{alert.detail}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
