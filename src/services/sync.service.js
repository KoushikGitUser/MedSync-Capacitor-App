import { syncStorageAdapter } from './sync-storage-adapter';
import { storageAdapter } from './storage-adapter';
import { db } from './db';
import { API_URL, API_SECRET, apiConfigured } from '@/config/api';
import useSyncStore from '@/stores/syncStore';
import { nowISO } from '@/utils/date';
import b2bService from './b2b.service';

// Sync priority by table: lower number = synced first
const TABLE_PRIORITIES = {
  // Retail
  sales: 1,
  sale_items: 2,
  purchases: 3,
  purchase_items: 4,
  medicines: 5,
  medicine_batches: 5,
  customers: 6,
  suppliers: 6,
  stock_logs: 7,
  // Wholesale
  parties: 3,
  wholesale_invoices: 4,
  wholesale_invoice_items: 5,
  receipts: 6,
  receipt_allocations: 6,
  sales_orders: 7,
  sales_order_items: 7,
  schemes: 8,
  salesmen: 8,
  beats: 8,
  deliveries: 8,
  audit_logs: 9,
};

function syncHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (API_SECRET) headers['Authorization'] = `Bearer ${API_SECRET}`;
  return headers;
}

let _autoSyncTimer = null;

const syncService = {
  // ── Configuration ──

  isConfigured() {
    return apiConfigured();
  },

  // ── Enqueue ──

  async enqueue(tableName, recordId, operation, payload) {
    const priority = TABLE_PRIORITIES[tableName] || 5;
    try {
      await syncStorageAdapter.enqueue({ tableName, recordId, operation, payload, priority });
      const store = useSyncStore.getState();
      store.setPendingCount((store.pendingCount || 0) + 1);
    } catch (err) {
      console.error('[syncService] enqueue failed:', err);
    }
  },

  // ── Stats ──

  async getStats() {
    const [queueStats, allPending] = await Promise.all([
      syncStorageAdapter.getQueueStats(),
      syncStorageAdapter.countAllPending(),
    ]);
    return { ...queueStats, allPending };
  },

  async getRecentLogs(limit = 20) {
    return syncStorageAdapter.getRecentLogs(limit);
  },

  async getFailedItems() {
    return syncStorageAdapter.getFailedItems();
  },

  async retryFailed() {
    await syncStorageAdapter.resetFailedItems();
    const stats = await this.getStats();
    const store = useSyncStore.getState();
    store.setPendingCount(stats.allPending);
    store.setFailedCount(stats.failed);
  },

  async clearSynced() {
    await syncStorageAdapter.clearSyncedItems();
  },

  // ── Queue Processor ──

  async processQueue() {
    if (!apiConfigured()) {
      return { pushed: 0, failed: 0, skipped: 'api_not_configured' };
    }

    const store = useSyncStore.getState();
    if (store.isSyncing) {
      return { pushed: 0, failed: 0, skipped: 'already_syncing' };
    }
    store.setSyncing(true);

    const logId = await syncStorageAdapter.createSyncLog({ syncType: 'push' });
    let pushed = 0;
    let failed = 0;

    try {
      const batch = await syncStorageAdapter.getNextBatch(20);

      for (const item of batch) {
        await syncStorageAdapter.updateItemStatus(item.id, { status: 'processing' });

        let payload;
        try {
          payload = JSON.parse(item.payload);
        } catch {
          payload = item.payload;
        }

        // Exponential backoff to avoid hammering a flaky connection
        if (item.retry_count > 0) {
          const delayMs = Math.min(500 * Math.pow(2, item.retry_count - 1), 10000);
          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }

        try {
          const res = await fetch(`${API_URL}/api/sync/${item.table_name}`, {
            method: 'POST',
            headers: syncHeaders(),
            body: JSON.stringify({
              operation: item.operation,
              record_id: item.record_id,
              payload,
            }),
          });

          if (!res.ok) {
            const errText = await res.text().catch(() => res.statusText);
            throw new Error(`${res.status} ${errText}`);
          }

          const data = await res.json();

          // Mark record as synced locally — use server's updated_at if returned
          if (item.operation !== 'delete') {
            const serverTimestamp = data.record?.updated_at || nowISO();
            await db.run(
              `UPDATE "${item.table_name}" SET sync_status = 1, updated_at = ? WHERE id = ?`,
              [serverTimestamp, item.record_id]
            ).catch(() => {});
          }

          await syncStorageAdapter.updateItemStatus(item.id, {
            status: 'synced',
            processedAt: nowISO(),
          });
          pushed++;

        } catch (err) {
          const isLastRetry = (item.retry_count + 1) >= item.max_retries;
          await syncStorageAdapter.updateItemStatus(item.id, {
            status: isLastRetry ? 'failed' : 'pending',
            lastError: err.message || 'Unknown error',
            incrementRetry: true,
          });
          failed++;
        }
      }

      await syncStorageAdapter.completeSyncLog(logId, {
        status: failed === 0 ? 'completed' : pushed > 0 ? 'partial' : 'failed',
        recordsPushed: pushed,
        recordsFailed: failed,
      });
    } catch (err) {
      console.error('[syncService] processQueue error:', err);
      await syncStorageAdapter.completeSyncLog(logId, {
        status: 'failed',
        recordsPushed: pushed,
        recordsFailed: failed,
        errorDetails: err.message,
      });
    } finally {
      store.setSyncing(false);
    }

    const stats = await this.getStats();
    store.setPendingCount(stats.allPending);
    store.setFailedCount(stats.failed);

    return { pushed, failed };
  },

  // ── Auto-Sync Timer ──

  async startAutoSync() {
    if (_autoSyncTimer) return;

    const intervalStr = await storageAdapter.getSetting('sync_interval_minutes');
    const intervalMinutes = parseInt(intervalStr, 10) || 15;
    const intervalMs = intervalMinutes * 60 * 1000;

    _autoSyncTimer = setInterval(async () => {
      const store = useSyncStore.getState();
      if (!store.isOnline || store.isSyncing) return;
      if (!syncService.isConfigured()) return;

      await syncService.processQueue();

      // Pull incoming B2B invoices from server
      try {
        const pharmacyId = (await storageAdapter.getSetting('pharmacy_id')) || null;
        if (pharmacyId) {
          await b2bService.pullFromServer(pharmacyId);
          await b2bService.pollOutgoingStatus(pharmacyId);
        }
      } catch (err) {
        console.warn('[syncService] B2B pull failed:', err.message);
      }

      const now = nowISO();
      await storageAdapter.setSetting('last_sync_at', now);
      useSyncStore.getState().setLastSyncAt(now);
    }, intervalMs);
  },

  stopAutoSync() {
    if (_autoSyncTimer) {
      clearInterval(_autoSyncTimer);
      _autoSyncTimer = null;
    }
  },

  // ── Bootstrap ──

  async initSyncCounts() {
    try {
      const [stats, lastSync] = await Promise.all([
        this.getStats(),
        storageAdapter.getSetting('last_sync_at'),
      ]);
      const store = useSyncStore.getState();
      store.setPendingCount(stats.allPending);
      store.setFailedCount(stats.failed);
      store.setApiConfigured(apiConfigured());
      if (lastSync) store.setLastSyncAt(lastSync);
    } catch (err) {
      console.error('[syncService] initSyncCounts failed:', err);
    }
  },
};

export { syncService };
export default syncService;
