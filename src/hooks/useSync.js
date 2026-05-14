import { useState, useEffect, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import useSyncStore from '@/stores/syncStore';
import { syncService } from '@/services/sync.service';
import { storageAdapter } from '@/services/storage-adapter';
import { nowISO } from '@/utils/date';

/**
 * Hook for the SyncStatusPage — loads sync logs, exposes sync actions,
 * and maintains the network listener.
 */
export default function useSync() {
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const failedCount = useSyncStore((s) => s.failedCount);
  const lastSyncAt = useSyncStore((s) => s.lastSyncAt);
  const isSyncing = useSyncStore((s) => s.isSyncing);
  const isOnline = useSyncStore((s) => s.isOnline);
  const apiConfigured = useSyncStore((s) => s.apiConfigured);

  const [syncLogs, setSyncLogs] = useState([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(true);

  const loadData = useCallback(async () => {
    setIsLoadingLogs(true);
    try {
      const [logs, stats] = await Promise.all([
        syncService.getRecentLogs(20),
        syncService.getStats(),
      ]);
      setSyncLogs(logs);
      const store = useSyncStore.getState();
      store.setPendingCount(stats.allPending);
      store.setFailedCount(stats.failed);
    } finally {
      setIsLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Network listener
  useEffect(() => {
    const setOnline = (val) => useSyncStore.getState().setOnline(val);

    if (Capacitor.isNativePlatform()) {
      let removeListener;
      import('@capacitor/network').then(({ Network }) => {
        Network.getStatus().then((s) => setOnline(s.connected));
        Network.addListener('networkStatusChange', (s) => setOnline(s.connected)).then((h) => {
          removeListener = h;
        });
      });
      return () => {
        if (removeListener) removeListener.remove();
      };
    } else {
      setOnline(navigator.onLine);
      const on = () => setOnline(true);
      const off = () => setOnline(false);
      window.addEventListener('online', on);
      window.addEventListener('offline', off);
      return () => {
        window.removeEventListener('online', on);
        window.removeEventListener('offline', off);
      };
    }
  }, []);

  const triggerSync = useCallback(async () => {
    if (isSyncing || !isOnline || !apiConfigured) return;
    await syncService.processQueue();
    const now = nowISO();
    await storageAdapter.setSetting('last_sync_at', now);
    useSyncStore.getState().setLastSyncAt(now);
    await loadData();
  }, [isSyncing, isOnline, apiConfigured, loadData]);

  const retryFailed = useCallback(async () => {
    await syncService.retryFailed();
    await loadData();
  }, [loadData]);

  const clearSynced = useCallback(async () => {
    await syncService.clearSynced();
    await loadData();
  }, [loadData]);

  return {
    pendingCount,
    failedCount,
    lastSyncAt,
    isSyncing,
    isOnline,
    apiConfigured,
    syncLogs,
    isLoadingLogs,
    triggerSync,
    retryFailed,
    clearSynced,
    refresh: loadData,
  };
}
