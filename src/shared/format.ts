import { GB } from './constants';

export function formatCurrency(amount: number): string {
  if (!Number.isFinite(amount)) return '$0.00';
  if (Math.abs(amount) >= 100) return `$${amount.toFixed(2)}`;
  return `$${amount.toFixed(3)}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes)) return '0 B';
  if (Math.abs(bytes) < 1024) return `${bytes.toFixed(0)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 'B';
  for (const u of units) {
    if (Math.abs(value) < 1024) break;
    value /= 1024;
    unit = u;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${unit}`;
}

export function formatGb(bytes: number): string {
  return `${(bytes / GB).toFixed(2)} GB`;
}

export function formatCuHours(seconds: number): string {
  return `${(seconds / 3600).toFixed(2)} CU-hrs`;
}

export function formatRelativeTime(iso: string, now = Date.now()): string {
  const diffMs = now - Date.parse(iso);
  if (Number.isNaN(diffMs)) return iso;
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatDate(dateIso: string): string {
  return new Date(dateIso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}
