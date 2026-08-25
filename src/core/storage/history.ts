/**
 * Historical monthly cost records.
 *
 * The consumption API only serves the current + previous billing period, so:
 * - API-derived records are refreshed each poll for those two months.
 * - Older months come from manually entered invoice totals (seeded from the
 *   user's billing console history; fully editable in Settings).
 */

const HISTORY_KEY = 'monthlyHistory';
const INVOICES_KEY = 'manualInvoices';

export interface MonthlyRecord {
  /** YYYY-MM */
  month: string;
  /** Project ID → cost that month. */
  byProject: Record<string, number>;
  total: number;
  source: 'api' | 'invoice';
}

/** User-entered invoice totals, keyed YYYY-MM. */
export type ManualInvoices = Record<string, number>;

/**
 * Invoice history from the Neon billing console (invoice issued on the 1st-2nd
 * covers the PREVIOUS month's usage). Editable in Settings.
 */
export const DEFAULT_INVOICES: ManualInvoices = {
  '2026-01': 3.28,
  '2026-02': 15.36,
  '2026-03': 35.19,
  '2026-04': 39.05,
  '2026-05': 53.51,
  '2026-06': 79.61,
  '2026-07': 62.02,
};

export async function getMonthlyHistory(): Promise<MonthlyRecord[]> {
  const result = await chrome.storage.local.get([HISTORY_KEY, INVOICES_KEY]);
  const apiRecords = (result[HISTORY_KEY] as MonthlyRecord[] | undefined) ?? [];
  const invoices = { ...DEFAULT_INVOICES, ...((result[INVOICES_KEY] as ManualInvoices) ?? {}) };
  const invoiceRecords: MonthlyRecord[] = Object.entries(invoices).map(([month, total]) => ({
    month,
    byProject: {},
    total,
    source: 'invoice',
  }));
  // API records win for months they cover; invoices fill the past.
  const apiMonths = new Set(apiRecords.map((r) => r.month));
  return [...apiRecords, ...invoiceRecords.filter((r) => !apiMonths.has(r.month))].sort((a, b) =>
    a.month.localeCompare(b.month),
  );
}

export async function saveApiMonthlyRecords(records: MonthlyRecord[]): Promise<void> {
  const result = await chrome.storage.local.get(HISTORY_KEY);
  const stored = (result[HISTORY_KEY] as MonthlyRecord[] | undefined) ?? [];
  // Fresh API records replace stored ones for the same month.
  const byMonth = new Map<string, MonthlyRecord>();
  for (const r of stored) byMonth.set(r.month, r);
  for (const r of records) byMonth.set(r.month, r);
  await chrome.storage.local.set({
    [HISTORY_KEY]: [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)),
  });
}

export async function getManualInvoices(): Promise<ManualInvoices> {
  const result = await chrome.storage.local.get(INVOICES_KEY);
  return { ...DEFAULT_INVOICES, ...((result[INVOICES_KEY] as ManualInvoices) ?? {}) };
}

export async function saveManualInvoices(invoices: ManualInvoices): Promise<void> {
  await chrome.storage.local.set({ [INVOICES_KEY]: invoices });
}
