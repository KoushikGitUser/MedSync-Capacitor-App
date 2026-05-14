import { db } from './db';

function isNative() { return db.isReady(); }

const LS_CONNECTIONS = 'medsync:pharmacy_connections';
const LS_TRANSACTIONS = 'medsync:b2b_transactions';
const LS_TRANSACTION_ITEMS = 'medsync:b2b_transaction_items';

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

export const b2bStorageAdapter = {

  // ── Connections ──

  async getConnections() {
    if (isNative()) {
      return db.query('SELECT * FROM pharmacy_connections ORDER BY created_at DESC', []);
    }
    return lsGet(LS_CONNECTIONS) || [];
  },

  async getConnectionById(id) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM pharmacy_connections WHERE id = ?', [id]);
      return rows[0] || null;
    }
    const all = lsGet(LS_CONNECTIONS) || [];
    return all.find((c) => c.id === id) || null;
  },

  async insertConnection(conn) {
    if (isNative()) {
      const fields = ['id', 'connection_code', 'partner_pharmacy_id', 'partner_name', 'relationship', 'status', 'created_at', 'updated_at'];
      await db.run(
        `INSERT INTO pharmacy_connections (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => conn[f] ?? null)
      );
      return;
    }
    const all = lsGet(LS_CONNECTIONS) || [];
    all.push(conn);
    lsSet(LS_CONNECTIONS, all);
  },

  async updateConnection(id, updates) {
    if (isNative()) {
      const sets = Object.keys(updates).map((k) => `${k} = ?`).join(', ');
      await db.run(
        `UPDATE pharmacy_connections SET ${sets} WHERE id = ?`,
        [...Object.values(updates), id]
      );
      return;
    }
    const all = lsGet(LS_CONNECTIONS) || [];
    const idx = all.findIndex((c) => c.id === id);
    if (idx !== -1) {
      all[idx] = { ...all[idx], ...updates };
      lsSet(LS_CONNECTIONS, all);
    }
  },

  // ── Transactions ──

  async getPendingIncoming() {
    if (isNative()) {
      return db.query(
        "SELECT * FROM b2b_transactions WHERE direction = 'incoming' AND status = 'pending' ORDER BY transaction_date DESC",
        []
      );
    }
    const all = lsGet(LS_TRANSACTIONS) || [];
    return all.filter((t) => t.direction === 'incoming' && t.status === 'pending');
  },

  async getTransactionById(id) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM b2b_transactions WHERE id = ?', [id]);
      if (!rows[0]) return null;
      const items = await db.query('SELECT * FROM b2b_transaction_items WHERE transaction_id = ? ORDER BY rowid', [id]);
      return { transaction: rows[0], items };
    }
    const txns = lsGet(LS_TRANSACTIONS) || [];
    const transaction = txns.find((t) => t.id === id) || null;
    if (!transaction) return null;
    const allItems = lsGet(LS_TRANSACTION_ITEMS) || [];
    const items = allItems.filter((i) => i.transaction_id === id);
    return { transaction, items };
  },

  async insertTransaction(txn) {
    if (isNative()) {
      const fields = [
        'id', 'connection_id', 'direction', 'type', 'status', 'source_ref_id',
        'source_ref_no', 'source_pharmacy_name', 'transaction_date', 'total_amount',
        'notes', 'rejection_reason', 'converted_ref_id', 'converted_ref_no',
        'synced_at', 'created_at', 'updated_at',
      ];
      await db.run(
        `INSERT INTO b2b_transactions (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => txn[f] ?? null)
      );
      return;
    }
    const all = lsGet(LS_TRANSACTIONS) || [];
    all.push(txn);
    lsSet(LS_TRANSACTIONS, all);
  },

  async updateTransaction(id, updates) {
    if (isNative()) {
      const sets = Object.keys(updates).map((k) => `${k} = ?`).join(', ');
      await db.run(
        `UPDATE b2b_transactions SET ${sets} WHERE id = ?`,
        [...Object.values(updates), id]
      );
      return;
    }
    const all = lsGet(LS_TRANSACTIONS) || [];
    const idx = all.findIndex((t) => t.id === id);
    if (idx !== -1) {
      all[idx] = { ...all[idx], ...updates };
      lsSet(LS_TRANSACTIONS, all);
    }
  },

  async insertTransactionItems(items) {
    if (isNative()) {
      for (const item of items) {
        const fields = [
          'id', 'transaction_id', 'medicine_id', 'medicine_name', 'batch_no',
          'expiry_date', 'hsn_code', 'qty', 'free_qty', 'rate', 'mrp',
          'gst_percent', 'total_amount',
          'qty_unit', 'original_qty', 'pack_size',
        ];
        await db.run(
          `INSERT INTO b2b_transaction_items (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
          fields.map((f) => item[f] ?? null)
        );
      }
      return;
    }
    const all = lsGet(LS_TRANSACTION_ITEMS) || [];
    all.push(...items);
    lsSet(LS_TRANSACTION_ITEMS, all);
  },

  // ── Upsert for pull (skip already-actioned) ──

  async upsertIncomingTransaction(txn, items) {
    if (isNative()) {
      // Check if transaction already exists
      const existing = await db.query('SELECT id, status FROM b2b_transactions WHERE id = ?', [txn.id]);
      if (existing[0]) {
        // Only update if still pending (don't overwrite approved/rejected/converted)
        if (existing[0].status === 'pending') {
          await this.updateTransaction(txn.id, {
            status: txn.status,
            total_amount: txn.total_amount,
            synced_at: txn.synced_at,
            updated_at: txn.updated_at,
          });
        }
        return;
      }
      await this.insertTransaction(txn);
      if (items && items.length > 0) {
        await this.insertTransactionItems(items);
      }
      return;
    }

    // Browser fallback
    const all = lsGet(LS_TRANSACTIONS) || [];
    const idx = all.findIndex((t) => t.id === txn.id);
    if (idx !== -1) {
      if (all[idx].status === 'pending') {
        all[idx] = { ...all[idx], status: txn.status, total_amount: txn.total_amount, synced_at: txn.synced_at, updated_at: txn.updated_at };
        lsSet(LS_TRANSACTIONS, all);
      }
      return;
    }
    all.push(txn);
    lsSet(LS_TRANSACTIONS, all);
    if (items && items.length > 0) {
      await this.insertTransactionItems(items);
    }
  },

  // ── Medicine lookup by name ──

  async findMedicineByName(name) {
    if (isNative()) {
      const rows = await db.query(
        'SELECT id, name FROM medicines WHERE name = ? COLLATE NOCASE AND is_deleted = 0 LIMIT 1',
        [name]
      );
      return rows[0] || null;
    }
    const medicines = JSON.parse(localStorage.getItem('medsync:medicines') || '[]');
    return medicines.find((m) => m.name?.toLowerCase() === name?.toLowerCase() && !m.is_deleted) || null;
  },

  // ── Supplier lookup by connection_id ──

  async findSupplierByConnectionId(connectionId) {
    if (isNative()) {
      const rows = await db.query(
        'SELECT * FROM suppliers WHERE connection_id = ? AND is_deleted = 0 LIMIT 1',
        [connectionId]
      );
      return rows[0] || null;
    }
    const suppliers = JSON.parse(localStorage.getItem('medsync:suppliers') || '[]');
    return suppliers.find((s) => s.connection_id === connectionId && !s.is_deleted) || null;
  },

  // ── Check for duplicate GRN ──

  async purchaseExistsForTransaction(transactionId) {
    if (isNative()) {
      const rows = await db.query(
        'SELECT id FROM purchases WHERE b2b_transaction_id = ? AND is_deleted = 0 LIMIT 1',
        [transactionId]
      );
      return rows.length > 0;
    }
    const purchases = JSON.parse(localStorage.getItem('medsync:purchases') || '[]');
    return purchases.some((p) => p.b2b_transaction_id === transactionId && !p.is_deleted);
  },
};
