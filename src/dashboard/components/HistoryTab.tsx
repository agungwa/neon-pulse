import { useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import {
  getMonthlyHistory,
  type MonthlyRecord,
} from '../../core/storage/history';
import type { MonitorSnapshot } from '../../core/storage/snapshots';
import { formatCurrency } from '../../shared/format';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

const CURRENT_MONTH = new Date().toISOString().slice(0, 7);

export function HistoryTab({ snapshot }: { snapshot: MonitorSnapshot | null }) {
  const [history, setHistory] = useState<MonthlyRecord[] | null>(null);

  useEffect(() => {
    const load = () => void getMonthlyHistory().then(setHistory);
    load();
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && ('monthlyHistory' in changes || 'manualInvoices' in changes)) load();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

  if (!history) return <div className="empty-state">Loading…</div>;

  const nameById = new Map((snapshot?.projects ?? []).map((p) => [p.id, p.name]));

  return (
    <div className="history-page">
      <div className="card wide">
        <h2>Monthly spend</h2>
        {history.length === 0 ? (
          <div className="muted">No history yet — it builds up as the extension polls.</div>
        ) : (
          <>
            <div className="chart-wrap tall">
              <Bar
                data={{
                  labels: history.map((r) =>
                    r.month === CURRENT_MONTH ? `${r.month} (so far)` : r.month,
                  ),
                  datasets: [
                    {
                      label: 'Total',
                      data: history.map((r) => r.total),
                      backgroundColor: history.map((r) =>
                        r.month === CURRENT_MONTH ? '#7c8b99' : '#00e599',
                      ),
                      borderRadius: 3,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    tooltip: { callbacks: { label: (i) => formatCurrency(i.parsed.y ?? 0) } },
                  },
                  scales: { y: { beginAtZero: true } },
                }}
              />
            </div>
            <p className="muted small">
              Older months come from invoice totals entered in Settings (adjustable); the last two
              months are computed from the Neon consumption API.
            </p>
          </>
        )}
      </div>

      <div className="card wide">
        <h2>Per-project breakdown by month</h2>
        <PerProjectTable history={history} nameById={nameById} />
      </div>
    </div>
  );
}

function PerProjectTable({
  history,
  nameById,
}: {
  history: MonthlyRecord[];
  nameById: Map<string, string>;
}) {
  // Only months with per-project detail (API-derived).
  const detailed = history.filter((r) => Object.keys(r.byProject).length > 0);
  if (detailed.length === 0) {
    return (
      <div className="muted">
        Per-project history appears after the first refresh (covers the current and previous
        month).
      </div>
    );
  }
  const projectIds = [
    ...new Set(detailed.flatMap((r) => Object.keys(r.byProject))),
  ].sort((a, b) => {
    const totals = (id: string) => detailed.reduce((s, r) => s + (r.byProject[id] ?? 0), 0);
    return totals(b) - totals(a);
  });
  const current = detailed[detailed.length - 1];
  const previous = detailed[detailed.length - 2];

  return (
    <table>
      <thead>
        <tr>
          <th>Project</th>
          {detailed.map((r) => (
            <th key={r.month} className="num">
              {r.month === CURRENT_MONTH ? `${r.month} (so far)` : r.month}
            </th>
          ))}
          <th className="num">Trend</th>
        </tr>
      </thead>
      <tbody>
        {projectIds.map((id) => {
          const prevCost = previous?.byProject[id] ?? 0;
          const currCost = current?.byProject[id] ?? 0;
          const delta = prevCost > 0 ? ((currCost - prevCost) / prevCost) * 100 : null;
          return (
            <tr key={id}>
              <td>{nameById.get(id) ?? id}</td>
              {detailed.map((r) => (
                <td key={r.month} className="num">
                  {r.byProject[id] !== undefined ? formatCurrency(r.byProject[id]) : '—'}
                </td>
              ))}
              <td className="num">
                {delta === null ? (
                  <span className="muted">—</span>
                ) : (
                  <span className={delta > 15 ? 'trend-up' : delta < -15 ? 'trend-down' : 'muted'}>
                    {delta > 0 ? '+' : ''}
                    {delta.toFixed(0)}%
                  </span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
