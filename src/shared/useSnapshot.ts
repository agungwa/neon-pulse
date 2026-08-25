import { useCallback, useEffect, useState } from 'react';
import { getSnapshot, type MonitorSnapshot } from '../core/storage/snapshots';

/** Loads the snapshot, subscribes to storage changes, and supports manual refresh. */
export function useSnapshot(): {
  snapshot: MonitorSnapshot | null;
  refreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
} {
  const [snapshot, setSnapshot] = useState<MonitorSnapshot | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () => void getSnapshot().then(setSnapshot);
    load();
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && 'snapshot' in changes) load();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }, []);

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

  return { snapshot, refreshing, error, refresh };
}
