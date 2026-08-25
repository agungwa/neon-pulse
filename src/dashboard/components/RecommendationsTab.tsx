import { useEffect, useMemo, useState } from 'react';
import type { MonitorSnapshot } from '../../core/storage/snapshots';
import { buildRecommendations, type Recommendation } from '../../core/recommendations';
import { effectiveRates, type Settings } from '../../core/storage/settings';
import { getSettings } from '../../core/storage/settings';
import { getMonthlyHistory } from '../../core/storage/history';
import { formatCurrency } from '../../shared/format';

function useSettings(): Settings | null {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    void getSettings().then(setSettings);
  }, []);
  return settings;
}

/** Total of the previous calendar month from stored history (invoice or API). */
function usePreviousMonthTotal(): number | undefined {
  const [total, setTotal] = useState<number | undefined>(undefined);
  useEffect(() => {
    const prev = new Date();
    prev.setUTCMonth(prev.getUTCMonth() - 1);
    const prevMonth = prev.toISOString().slice(0, 7);
    void getMonthlyHistory().then((h) => {
      const record = h.find((r) => r.month === prevMonth);
      if (record) setTotal(record.total);
    });
  }, []);
  return total;
}

export function RecommendationsTab({ snapshot }: { snapshot: MonitorSnapshot | null }) {
  const settings = useSettings();
  const prevMonthTotal = usePreviousMonthTotal();

  const recommendations = useMemo<Recommendation[]>(() => {
    if (!snapshot || !settings) return [];
    return buildRecommendations(snapshot, effectiveRates(settings), prevMonthTotal);
  }, [snapshot, settings, prevMonthTotal]);

  if (!snapshot) return <div className="empty-state">No data yet — refresh first.</div>;

  const totalSavings = recommendations.reduce((s, r) => s + (r.estimatedSavingsUsd ?? 0), 0);

  return (
    <div className="rec-page">
      {recommendations.length === 0 ? (
        <div className="empty-state">
          No optimization opportunities detected — your setup looks lean.
        </div>
      ) : (
        <>
          {totalSavings > 0 && (
            <div className="savings-banner">
              Estimated potential savings: <strong>{formatCurrency(totalSavings)}</strong> per month
            </div>
          )}
          <ul className="rec-list">
            {recommendations.map((rec) => (
              <li key={rec.id} className={`rec ${rec.severity}`}>
                <div className="alert-head">
                  <span className="alert-title">{rec.title}</span>
                  {rec.estimatedSavingsUsd !== undefined && (
                    <span className="pill sev-savings">
                      ~{formatCurrency(rec.estimatedSavingsUsd)}/mo
                    </span>
                  )}
                </div>
                <div className="alert-detail">{rec.detail}</div>
                {rec.consoleUrl && (
                  <a className="rec-link" href={rec.consoleUrl} target="_blank" rel="noreferrer">
                    Open in Neon Console →
                  </a>
                )}
              </li>
            ))}
          </ul>
          <p className="muted small">
            Estimates are indicative: idle compute share is assumed, and deleting branches or
            projects is only safe if you no longer need them.
          </p>
        </>
      )}
    </div>
  );
}
