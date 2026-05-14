import { db } from './db';

function isNative() { return db.isReady(); }

const LS_INVOICES = 'medsync:wholesale_invoices';
const LS_INVOICE_ITEMS = 'medsync:wholesale_invoice_items';
const LS_STOCK_LOGS = 'medsync:stock_logs';
const LS_BATCHES = 'medsync:medicine_batches';
const LS_PARTIES = 'medsync:parties';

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

function applyFilter(invoice, filter) {
  switch (filter) {
    case 'unpaid':
      return invoice.payment_status === 'unpaid' && !invoice.is_credit_note;
    case 'partial':
      return invoice.payment_status === 'partial' && !invoice.is_credit_note;
    case 'paid':
      return invoice.payment_status === 'paid' && !invoice.is_credit_note;
    case 'creditNotes':
      return invoice.is_credit_note === 1;
    default:
      return true;
  }
}

export const wholesaleStorageAdapter = {
  // ── Search & List ──

  async searchInvoices(query, { filter = 'all', page = 1, limit = 20 } = {}) {
    if (isNative()) {
      let baseWhere = 'wi.is_deleted = 0';
      const params = [];

      switch (filter) {
        case 'unpaid':
          baseWhere += " AND wi.payment_status = 'unpaid' AND wi.is_credit_note = 0";
          break;
        case 'partial':
          baseWhere += " AND wi.payment_status = 'partial' AND wi.is_credit_note = 0";
          break;
        case 'paid':
          baseWhere += " AND wi.payment_status = 'paid' AND wi.is_credit_note = 0";
          break;
        case 'creditNotes':
          baseWhere += ' AND wi.is_credit_note = 1';
          break;
      }

      if (query && query.trim()) {
        const q = `%${query.trim()}%`;
        baseWhere += ' AND (p.name LIKE ? COLLATE NOCASE OR wi.local_invoice_no LIKE ? COLLATE NOCASE)';
        params.push(q, q);
      }

      const countSql = `SELECT COUNT(*) as count FROM wholesale_invoices wi LEFT JOIN parties p ON wi.party_id = p.id WHERE ${baseWhere}`;
      const countRows = await db.query(countSql, params);
      const totalCount = countRows[0]?.count || 0;

      const offset = (page - 1) * limit;
      const dataSql = `SELECT wi.*, p.name as party_name, p.category as party_category FROM wholesale_invoices wi LEFT JOIN parties p ON wi.party_id = p.id WHERE ${baseWhere} ORDER BY wi.invoice_date DESC, wi.created_at DESC LIMIT ? OFFSET ?`;
      const invoices = await db.query(dataSql, [...params, limit, offset]);

      return { invoices, totalCount };
    }

    // Browser fallback
    const all = (lsGet(LS_INVOICES) || []).filter((i) => !i.is_deleted);
    const parties = lsGet(LS_PARTIES) || [];
    const partyMap = {};
    parties.forEach((p) => { partyMap[p.id] = p; });

    let filtered = all.filter((i) => {
      const matchSearch = !query || (() => {
        const q = query.toLowerCase();
        const pName = partyMap[i.party_id]?.name || '';
        return pName.toLowerCase().includes(q) || (i.local_invoice_no || '').toLowerCase().includes(q);
      })();
      return matchSearch && applyFilter(i, filter);
    });
    filtered.sort((a, b) => (b.invoice_date || '').localeCompare(a.invoice_date || ''));

    const totalCount = filtered.length;
    const offset = (page - 1) * limit;
    const invoices = filtered.slice(offset, offset + limit).map((i) => ({
      ...i,
      party_name: partyMap[i.party_id]?.name || '',
    }));

    return { invoices, totalCount };
  },

  // ── Single Invoice ──

  async getInvoiceById(id) {
    if (isNative()) {
      const rows = await db.query(
        'SELECT wi.*, p.name as party_name, p.state as party_state, p.category as party_category FROM wholesale_invoices wi LEFT JOIN parties p ON wi.party_id = p.id WHERE wi.id = ?',
        [id]
      );
      return rows[0] || null;
    }
    const invoices = lsGet(LS_INVOICES) || [];
    const invoice = invoices.find((i) => i.id === id) || null;
    if (!invoice) return null;
    const parties = lsGet(LS_PARTIES) || [];
    const party = parties.find((p) => p.id === invoice.party_id);
    return { ...invoice, party_name: party?.name || '', party_state: party?.state || '' };
  },

  // ── Invoice Items ──

  async getInvoiceItems(invoiceId) {
    if (isNative()) {
      return db.query(
        'SELECT wii.*, m.generic_name FROM wholesale_invoice_items wii LEFT JOIN medicines m ON wii.medicine_id = m.id WHERE wii.invoice_id = ? ORDER BY wii.created_at',
        [invoiceId]
      );
    }
    const items = lsGet(LS_INVOICE_ITEMS) || [];
    return items.filter((i) => i.invoice_id === invoiceId);
  },

  // ── FIFO Batch for Sale (decrement) ──

  async getFIFOBatch(medicineId) {
    if (isNative()) {
      const rows = await db.query(
        `SELECT * FROM medicine_batches
         WHERE medicine_id = ? AND is_active = 1 AND is_deleted = 0
           AND stock_qty > 0 AND expiry_date > date('now')
         ORDER BY expiry_date ASC LIMIT 1`,
        [medicineId]
      );
      return rows[0] || null;
    }
    const batches = lsGet(LS_BATCHES) || [];
    const today = new Date().toISOString().split('T')[0];
    const available = batches.filter(
      (b) => b.medicine_id === medicineId && b.is_active && !b.is_deleted && b.stock_qty > 0 && b.expiry_date > today
    );
    available.sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
    return available[0] || null;
  },

  // ── Atomic Invoice Save ──

  async saveInvoiceTransaction(invoice, items, batchOps) {
    if (isNative()) {
      const statements = [];

      // 1. Insert invoice
      const iFields = [
        'id', 'invoice_no', 'local_invoice_no', 'party_id', 'invoice_date',
        'total_amount', 'discount_amount', 'gst_amount', 'cgst_amount',
        'sgst_amount', 'igst_amount', 'net_amount', 'payment_mode',
        'payment_status', 'payment_amount', 'eway_bill_no', 'notes',
        'is_credit_note', 'original_invoice_id', 'return_reason',
        'is_deleted', 'created_by', 'created_at', 'updated_at', 'sync_status',
      ];
      statements.push({
        statement: `INSERT INTO wholesale_invoices (${iFields.join(', ')}) VALUES (${iFields.map(() => '?').join(', ')})`,
        values: iFields.map((f) => invoice[f] ?? null),
      });

      // 2. Decrement batch stock for each item
      for (const op of batchOps) {
        statements.push({
          statement: 'UPDATE medicine_batches SET stock_qty = stock_qty - ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [op.qtyReduce, op.updatedAt, op.batchId],
        });
      }

      // 3. Insert invoice items
      for (const item of items) {
        const wFields = [
          'id', 'invoice_id', 'medicine_id', 'medicine_name', 'batch_id', 'batch_no',
          'expiry_date', 'hsn_code', 'qty', 'free_qty', 'mrp', 'selling_rate',
          'trade_discount', 'gst_percent', 'cgst_amount', 'sgst_amount',
          'igst_amount', 'total_amount',
          'qty_unit', 'original_qty', 'pack_size',
          'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO wholesale_invoice_items (${wFields.join(', ')}) VALUES (${wFields.map(() => '?').join(', ')})`,
          values: wFields.map((f) => item[f] ?? null),
        });
      }

      // 4. Insert stock logs
      const sFields = [
        'id', 'medicine_id', 'batch_id', 'log_type', 'reference_type',
        'reference_id', 'qty_change', 'stock_before', 'stock_after',
        'reason', 'created_by', 'created_at', 'sync_status',
      ];
      for (const op of batchOps) {
        statements.push({
          statement: `INSERT INTO stock_logs (${sFields.join(', ')}) VALUES (${sFields.map(() => '?').join(', ')})`,
          values: sFields.map((f) => op.stockLog[f] ?? null),
        });
      }

      // 5. Update party outstanding
      statements.push({
        statement: 'UPDATE parties SET outstanding_amount = outstanding_amount + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
        values: [invoice.net_amount, invoice.updated_at, invoice.party_id],
      });

      await db.executeTransaction(statements);
      return;
    }

    // Browser fallback
    try {
      const invoices = lsGet(LS_INVOICES) || [];
      invoices.push(invoice);
      lsSet(LS_INVOICES, invoices);

      // Decrement batches
      const batches = lsGet(LS_BATCHES) || [];
      for (const op of batchOps) {
        const idx = batches.findIndex((b) => b.id === op.batchId);
        if (idx !== -1) {
          batches[idx].stock_qty = Math.max(0, (batches[idx].stock_qty || 0) - op.qtyReduce);
          batches[idx].updated_at = op.updatedAt;
        }
      }
      lsSet(LS_BATCHES, batches);

      // Invoice items
      const existingItems = lsGet(LS_INVOICE_ITEMS) || [];
      existingItems.push(...items);
      lsSet(LS_INVOICE_ITEMS, existingItems);

      // Stock logs
      const existingLogs = lsGet(LS_STOCK_LOGS) || [];
      existingLogs.push(...batchOps.map((op) => op.stockLog));
      lsSet(LS_STOCK_LOGS, existingLogs);

      // Party outstanding
      const parties = lsGet(LS_PARTIES) || [];
      const pIdx = parties.findIndex((p) => p.id === invoice.party_id);
      if (pIdx !== -1) {
        parties[pIdx].outstanding_amount = (parties[pIdx].outstanding_amount || 0) + invoice.net_amount;
        parties[pIdx].updated_at = invoice.updated_at;
        lsSet(LS_PARTIES, parties);
      }
    } catch (err) {
      console.error('[wholesaleStorageAdapter] Browser save failed:', err);
      throw err;
    }
  },

  // ── Delete ──

  async deleteInvoice(id) {
    if (isNative()) {
      const now = new Date().toISOString();
      await db.run('UPDATE wholesale_invoices SET is_deleted = 1, updated_at = ? WHERE id = ?', [now, id]);
      return;
    }
    const invoices = lsGet(LS_INVOICES) || [];
    const idx = invoices.findIndex((i) => i.id === id);
    if (idx !== -1) {
      invoices[idx].is_deleted = 1;
      invoices[idx].updated_at = new Date().toISOString();
      lsSet(LS_INVOICES, invoices);
    }
  },

  // ── Credit Note Save ──

  async saveCreditNoteTransaction(invoice, items, batchRestoreOps) {
    if (isNative()) {
      const statements = [];

      // 1. Insert credit note record
      const iFields = [
        'id', 'invoice_no', 'local_invoice_no', 'party_id', 'invoice_date',
        'total_amount', 'discount_amount', 'gst_amount', 'cgst_amount',
        'sgst_amount', 'igst_amount', 'net_amount', 'payment_mode',
        'payment_status', 'payment_amount', 'eway_bill_no', 'notes',
        'is_credit_note', 'original_invoice_id', 'return_reason',
        'is_deleted', 'created_by', 'created_at', 'updated_at', 'sync_status',
      ];
      statements.push({
        statement: `INSERT INTO wholesale_invoices (${iFields.join(', ')}) VALUES (${iFields.map(() => '?').join(', ')})`,
        values: iFields.map((f) => invoice[f] ?? null),
      });

      // 2. Restore (increment) batch stock
      for (const op of batchRestoreOps) {
        statements.push({
          statement: 'UPDATE medicine_batches SET stock_qty = stock_qty + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [op.qtyRestore, op.updatedAt, op.batchId],
        });
      }

      // 3. Insert credit note items
      for (const item of items) {
        const wFields = [
          'id', 'invoice_id', 'medicine_id', 'medicine_name', 'batch_id', 'batch_no',
          'expiry_date', 'hsn_code', 'qty', 'free_qty', 'mrp', 'selling_rate',
          'trade_discount', 'gst_percent', 'cgst_amount', 'sgst_amount',
          'igst_amount', 'total_amount', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO wholesale_invoice_items (${wFields.join(', ')}) VALUES (${wFields.map(() => '?').join(', ')})`,
          values: wFields.map((f) => item[f] ?? null),
        });
      }

      // 4. Stock logs
      const sFields = [
        'id', 'medicine_id', 'batch_id', 'log_type', 'reference_type',
        'reference_id', 'qty_change', 'stock_before', 'stock_after',
        'reason', 'created_by', 'created_at', 'sync_status',
      ];
      for (const op of batchRestoreOps) {
        statements.push({
          statement: `INSERT INTO stock_logs (${sFields.join(', ')}) VALUES (${sFields.map(() => '?').join(', ')})`,
          values: sFields.map((f) => op.stockLog[f] ?? null),
        });
      }

      // 5. Credit original invoice's payment_amount (so balance_due drops)
      if (invoice.original_invoice_id) {
        statements.push({
          statement: `UPDATE wholesale_invoices
            SET payment_amount = payment_amount + ?,
                payment_status = CASE
                  WHEN payment_amount + ? >= net_amount THEN 'paid'
                  WHEN payment_amount + ? > 0 THEN 'partial'
                  ELSE 'unpaid'
                END,
                updated_at = ?
            WHERE id = ?`,
          values: [
            invoice.net_amount, invoice.net_amount, invoice.net_amount,
            invoice.updated_at, invoice.original_invoice_id,
          ],
        });
      }

      // 6. Reduce party outstanding
      statements.push({
        statement: 'UPDATE parties SET outstanding_amount = MAX(0, outstanding_amount - ?), updated_at = ?, sync_status = 0 WHERE id = ?',
        values: [invoice.net_amount, invoice.updated_at, invoice.party_id],
      });

      await db.executeTransaction(statements);
      return;
    }

    // Browser fallback
    const invoices = lsGet(LS_INVOICES) || [];
    invoices.push(invoice);

    // Credit original invoice's balance
    if (invoice.original_invoice_id) {
      const origIdx = invoices.findIndex((i) => i.id === invoice.original_invoice_id);
      if (origIdx !== -1) {
        const orig = invoices[origIdx];
        const newPaid = (orig.payment_amount || 0) + invoice.net_amount;
        invoices[origIdx].payment_amount = newPaid;
        invoices[origIdx].payment_status =
          newPaid >= orig.net_amount ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
        invoices[origIdx].updated_at = invoice.updated_at;
      }
    }
    lsSet(LS_INVOICES, invoices);

    const batches = lsGet(LS_BATCHES) || [];
    for (const op of batchRestoreOps) {
      const idx = batches.findIndex((b) => b.id === op.batchId);
      if (idx !== -1) {
        batches[idx].stock_qty = (batches[idx].stock_qty || 0) + op.qtyRestore;
        batches[idx].updated_at = op.updatedAt;
      }
    }
    lsSet(LS_BATCHES, batches);

    const existingItems = lsGet(LS_INVOICE_ITEMS) || [];
    existingItems.push(...items);
    lsSet(LS_INVOICE_ITEMS, existingItems);

    const existingLogs = lsGet(LS_STOCK_LOGS) || [];
    existingLogs.push(...batchRestoreOps.map((op) => op.stockLog));
    lsSet(LS_STOCK_LOGS, existingLogs);

    const parties = lsGet(LS_PARTIES) || [];
    const pIdx = parties.findIndex((p) => p.id === invoice.party_id);
    if (pIdx !== -1) {
      parties[pIdx].outstanding_amount = Math.max(0, (parties[pIdx].outstanding_amount || 0) - invoice.net_amount);
      parties[pIdx].updated_at = invoice.updated_at;
      lsSet(LS_PARTIES, parties);
    }
  },

  // ── Update Invoice Header (notes, eway bill, date) ──

  async updateInvoiceHeader(id, { notes, eway_bill_no, invoice_date, updated_at }) {
    if (isNative()) {
      await db.run(
        'UPDATE wholesale_invoices SET notes = ?, eway_bill_no = ?, invoice_date = ?, updated_at = ?, sync_status = 0 WHERE id = ?',
        [notes ?? null, eway_bill_no ?? null, invoice_date, updated_at, id]
      );
      return;
    }
    const invoices = lsGet(LS_INVOICES) || [];
    const idx = invoices.findIndex((i) => i.id === id);
    if (idx !== -1) {
      invoices[idx].notes = notes ?? null;
      invoices[idx].eway_bill_no = eway_bill_no ?? null;
      invoices[idx].invoice_date = invoice_date;
      invoices[idx].updated_at = updated_at;
      lsSet(LS_INVOICES, invoices);
    }
  },

  // ── Local Invoice Counter ──

  async getNextInvoiceNo() {
    if (isNative()) {
      const rows = await db.query(
        "SELECT invoice_counter, invoice_prefix FROM pharmacy LIMIT 1"
      );
      const counter = (rows[0]?.invoice_counter || 0) + 1;
      const prefix = rows[0]?.invoice_prefix || 'WINV';
      await db.run('UPDATE pharmacy SET invoice_counter = invoice_counter + 1, updated_at = ?', [new Date().toISOString()]);
      return `${prefix}-W${String(counter).padStart(4, '0')}`;
    }
    const count = parseInt(localStorage.getItem('medsync:w_invoice_counter') || '0') + 1;
    localStorage.setItem('medsync:w_invoice_counter', String(count));
    return `WINV-${String(count).padStart(4, '0')}`;
  },

  async getNextCreditNoteNo() {
    if (isNative()) {
      const rows = await db.query("SELECT COUNT(*) as count FROM wholesale_invoices WHERE is_credit_note = 1");
      const count = (rows[0]?.count || 0) + 1;
      return `CN-${String(count).padStart(4, '0')}`;
    }
    const count = parseInt(localStorage.getItem('medsync:cn_counter') || '0') + 1;
    localStorage.setItem('medsync:cn_counter', String(count));
    return `CN-${String(count).padStart(4, '0')}`;
  },
};
