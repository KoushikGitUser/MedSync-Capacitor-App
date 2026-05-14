import { db } from './db';
import { nowISO } from '@/utils/date';

function isNative() { return db.isReady(); }

const LS_SYNC_QUEUE = 'medsync:sync_queue';
const LS_SYNC_LOGS = 'medsync:sync_logs';

// localStorage keys to count pending items from (browser fallback)
const LS_PENDING_KEYS = [
  'medsync:sales',
  'medsync:sale_items',
  'medsync:purchases',
  'medsync:purchase_items',
  'medsync:medicines',
  'medsync:medicine_batches',
  'medsync:customers',
  'medsync:suppliers',
  'medsync:stock_logs',
];

function lsGet(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function lsSet(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function lsId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const syncStorageAdapter = {
  // ── Sync Queue ──

  async enqueue({ tableName, recordId, operation, payload, priority = 5 }) {
    const now = nowISO();
    if (isNative()) {
      const result = await db.run(
        `INSERT INTO sync_queue
           (table_name, record_id, operation, payload, priority, retry_count, max_retries, status, created_at)
         VALUES (?, ?, ?, ?, ?, 0, 10, 'pending', ?)`,
        [tableName, recordId, operation, JSON.stringify(payload), priority, now]
      );
      return result.lastId;
    }
    const queue = lsGet(LS_SYNC_QUEUE) || [];
    const id = lsId();
    queue.push({
      id,
      table_name: tableName,
      record_id: recordId,
      operation,
      payload: JSON.stringify(payload),
      priority,
      retry_count: 0,
      max_retries: 10,
      last_error: null,
      status: 'pending',
      created_at: now,
      processed_at: null,
    });
    lsSet(LS_SYNC_QUEUE, queue);
    return id;
  },

  async getNextBatch(limit = 20) {
    if (isNative()) {
      return db.query(
        `SELECT * FROM sync_queue
         WHERE status = 'pending' AND retry_count < max_retries
         ORDER BY priority ASC, created_at ASC
         LIMIT ?`,
        [limit]
      );
    }
    const queue = lsGet(LS_SYNC_QUEUE) || [];
    return queue
      .filter((item) => item.status === 'pending' && item.retry_count < item.max_retries)
      .sort((a, b) => a.priority - b.priority || a.created_at.localeCompare(b.created_at))
      .slice(0, limit);
  },

  async updateItemStatus(id, { status, lastError, processedAt, incrementRetry }) {
    if (isNative()) {
      const sets = ['status = ?'];
      const values = [status];
      if (lastError !== undefined) {
        sets.push('last_error = ?');
        values.push(lastError);
      }
      if (processedAt !== undefined) {
        sets.push('processed_at = ?');
        values.push(processedAt);
      }
      if (incrementRetry) {
        sets.push('retry_count = retry_count + 1');
      }
      values.push(id);
      await db.run(`UPDATE sync_queue SET ${sets.join(', ')} WHERE id = ?`, values);
      return;
    }
    const queue = lsGet(LS_SYNC_QUEUE) || [];
    const idx = queue.findIndex((item) => item.id === id);
    if (idx !== -1) {
      queue[idx] = {
        ...queue[idx],
        status,
        last_error: lastError !== undefined ? lastError : queue[idx].last_error,
        processed_at: processedAt !== undefined ? processedAt : queue[idx].processed_at,
        retry_count: incrementRetry
          ? (queue[idx].retry_count || 0) + 1
          : queue[idx].retry_count,
      };
      lsSet(LS_SYNC_QUEUE, queue);
    }
  },

  async getQueueStats() {
    if (isNative()) {
      const rows = await db.query(
        `SELECT status, COUNT(*) as count FROM sync_queue GROUP BY status`
      );
      const stats = { pending: 0, processing: 0, synced: 0, failed: 0 };
      for (const row of rows) {
        if (row.status in stats) stats[row.status] = Number(row.count);
      }
      return stats;
    }
    const queue = lsGet(LS_SYNC_QUEUE) || [];
    const stats = { pending: 0, processing: 0, synced: 0, failed: 0 };
    for (const item of queue) {
      if (item.status in stats) stats[item.status]++;
    }
    return stats;
  },

  async getFailedItems() {
    if (isNative()) {
      return db.query(
        `SELECT * FROM sync_queue WHERE status = 'failed' ORDER BY created_at DESC`
      );
    }
    const queue = lsGet(LS_SYNC_QUEUE) || [];
    return queue.filter((item) => item.status === 'failed');
  },

  async resetFailedItems() {
    if (isNative()) {
      await db.run(
        `UPDATE sync_queue
         SET status = 'pending', retry_count = 0, last_error = NULL
         WHERE status = 'failed'`
      );
      return;
    }
    const queue = lsGet(LS_SYNC_QUEUE) || [];
    lsSet(
      LS_SYNC_QUEUE,
      queue.map((item) =>
        item.status === 'failed'
          ? { ...item, status: 'pending', retry_count: 0, last_error: null }
          : item
      )
    );
  },

  async clearSyncedItems() {
    if (isNative()) {
      await db.run(`DELETE FROM sync_queue WHERE status = 'synced'`);
      return;
    }
    const queue = lsGet(LS_SYNC_QUEUE) || [];
    lsSet(LS_SYNC_QUEUE, queue.filter((item) => item.status !== 'synced'));
  },

  // ── Sync Logs ──

  async createSyncLog({ syncType }) {
    const now = nowISO();
    if (isNative()) {
      const result = await db.run(
        `INSERT INTO sync_logs
           (sync_type, records_pushed, records_pulled, records_failed, started_at, status)
         VALUES (?, 0, 0, 0, ?, 'in_progress')`,
        [syncType, now]
      );
      return result.lastId;
    }
    const logs = lsGet(LS_SYNC_LOGS) || [];
    const id = lsId();
    logs.unshift({
      id,
      sync_type: syncType,
      records_pushed: 0,
      records_pulled: 0,
      records_failed: 0,
      started_at: now,
      completed_at: null,
      status: 'in_progress',
      error_details: null,
    });
    lsSet(LS_SYNC_LOGS, logs);
    return id;
  },

  async completeSyncLog(id, { status, recordsPushed, recordsFailed, errorDetails }) {
    const now = nowISO();
    if (isNative()) {
      await db.run(
        `UPDATE sync_logs
         SET status = ?, records_pushed = ?, records_failed = ?, completed_at = ?, error_details = ?
         WHERE id = ?`,
        [status, recordsPushed, recordsFailed, now, errorDetails ?? null, id]
      );
      return;
    }
    const logs = lsGet(LS_SYNC_LOGS) || [];
    const idx = logs.findIndex((l) => l.id === id);
    if (idx !== -1) {
      logs[idx] = {
        ...logs[idx],
        status,
        records_pushed: recordsPushed,
        records_failed: recordsFailed,
        completed_at: now,
        error_details: errorDetails ?? null,
      };
      lsSet(LS_SYNC_LOGS, logs);
    }
  },

  async getRecentLogs(limit = 20) {
    if (isNative()) {
      return db.query(
        `SELECT * FROM sync_logs ORDER BY started_at DESC LIMIT ?`,
        [limit]
      );
    }
    const logs = lsGet(LS_SYNC_LOGS) || [];
    return logs.slice(0, limit);
  },

  // ── Pending Count (across all tables) ──

  async countAllPending() {
    // The number shown in the UI as "Pending items". Counts what `processQueue()`
    // will actually try to push, i.e. rows in sync_queue with status pending or
    // processing. We deliberately do NOT count records-with-sync_status=0 across
    // tables here, because that includes seeded reference data (master medicines,
    // default suppliers) that is intentionally not enqueued — counting those
    // would make "Sync Now" appear broken because pressing it can't reduce the
    // number (queue is empty even though the count is huge).
    if (isNative()) {
      const rows = await db.query(
        `SELECT COUNT(*) as total FROM sync_queue WHERE status IN ('pending', 'processing')`
      );
      return Number(rows[0]?.total) || 0;
    }
    const queue = lsGet(LS_SYNC_QUEUE) || [];
    return queue.filter((item) => item.status === 'pending' || item.status === 'processing').length;
  },
};
