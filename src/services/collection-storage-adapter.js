import { db } from './db';

function isNative() { return db.isReady(); }

const LS_RECEIPTS = 'medsync:receipts';
const LS_ALLOCATIONS = 'medsync:receipt_allocations';
const LS_INVOICES = 'medsync:wholesale_invoices';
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

export const collectionStorageAdapter = {
  // ── Atomic Receipt Save ──

  async saveReceiptTransaction(receipt, allocations) {
    if (isNative()) {
      const statements = [];

      // 1. Insert receipt
      const rFields = [
        'id', 'receipt_no', 'party_id', 'receipt_date', 'amount',
        'payment_mode', 'reference_no', 'notes', 'created_by',
        'created_at', 'updated_at', 'sync_status',
      ];
      statements.push({
        statement: `INSERT INTO receipts (${rFields.join(', ')}) VALUES (${rFields.map(() => '?').join(', ')})`,
        values: rFields.map((f) => receipt[f] ?? null),
      });

      // 2. Insert allocations + update each invoice payment_amount and payment_status
      for (const alloc of allocations) {
        const aFields = ['id', 'receipt_id', 'invoice_id', 'amount', 'created_at'];
        statements.push({
          statement: `INSERT INTO receipt_allocations (${aFields.join(', ')}) VALUES (${aFields.map(() => '?').join(', ')})`,
          values: aFields.map((f) => alloc[f] ?? null),
        });

        // Update invoice payment_amount and recalculate status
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
          values: [alloc.amount, alloc.amount, alloc.amount, receipt.updated_at, alloc.invoice_id],
        });
      }

      // 3. Reduce party outstanding
      statements.push({
        statement: 'UPDATE parties SET outstanding_amount = MAX(0, outstanding_amount - ?), updated_at = ?, sync_status = 0 WHERE id = ?',
        values: [receipt.amount, receipt.updated_at, receipt.party_id],
      });

      await db.executeTransaction(statements);
      return;
    }

    // Browser fallback
    const receipts = lsGet(LS_RECEIPTS) || [];
    receipts.push(receipt);
    lsSet(LS_RECEIPTS, receipts);

    const allocs = lsGet(LS_ALLOCATIONS) || [];
    allocs.push(...allocations);
    lsSet(LS_ALLOCATIONS, allocs);

    const invoices = lsGet(LS_INVOICES) || [];
    for (const alloc of allocations) {
      const idx = invoices.findIndex((i) => i.id === alloc.invoice_id);
      if (idx !== -1) {
        invoices[idx].payment_amount = (invoices[idx].payment_amount || 0) + alloc.amount;
        const paid = invoices[idx].payment_amount;
        const net = invoices[idx].net_amount || 0;
        invoices[idx].payment_status = paid >= net ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
        invoices[idx].updated_at = receipt.updated_at;
      }
    }
    lsSet(LS_INVOICES, invoices);

    const parties = lsGet(LS_PARTIES) || [];
    const pIdx = parties.findIndex((p) => p.id === receipt.party_id);
    if (pIdx !== -1) {
      parties[pIdx].outstanding_amount = Math.max(0, (parties[pIdx].outstanding_amount || 0) - receipt.amount);
      parties[pIdx].updated_at = receipt.updated_at;
      lsSet(LS_PARTIES, parties);
    }
  },

  // ── Search Receipts ──

  async searchReceipts(partyId, { page = 1, limit = 20 } = {}) {
    if (isNative()) {
      const where = partyId ? 'r.party_id = ?' : '1=1';
      const params = partyId ? [partyId] : [];
      const countRows = await db.query(`SELECT COUNT(*) as count FROM receipts r WHERE ${where}`, params);
      const totalCount = countRows[0]?.count || 0;
      const offset = (page - 1) * limit;
      const rows = await db.query(
        `SELECT r.*, p.name as party_name FROM receipts r LEFT JOIN parties p ON r.party_id = p.id WHERE ${where} ORDER BY r.receipt_date DESC, r.created_at DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );
      return { receipts: rows, totalCount };
    }

    const all = (lsGet(LS_RECEIPTS) || []);
    const parties = lsGet(LS_PARTIES) || [];
    const partyMap = Object.fromEntries(parties.map((p) => [p.id, p]));
    const filtered = partyId ? all.filter((r) => r.party_id === partyId) : all;
    filtered.sort((a, b) => (b.receipt_date || '').localeCompare(a.receipt_date || ''));
    const totalCount = filtered.length;
    const offset = (page - 1) * limit;
    return {
      receipts: filtered.slice(offset, offset + limit).map((r) => ({ ...r, party_name: partyMap[r.party_id]?.name || '' })),
      totalCount,
    };
  },

  // ── Party Ledger (invoices + receipts combined) ──

  async getPartyLedger(partyId, { dateFrom, dateTo } = {}) {
    if (isNative()) {
      const dateClause = dateFrom && dateTo
        ? 'AND entry_date BETWEEN ? AND ?'
        : dateFrom
          ? 'AND entry_date >= ?'
          : dateTo
            ? 'AND entry_date <= ?'
            : '';
      const dateParams = [dateFrom, dateTo].filter(Boolean);

      const invoices = await db.query(
        `SELECT id, local_invoice_no as ref_no, invoice_date as entry_date,
                CASE WHEN is_credit_note = 0 THEN net_amount ELSE 0 END as debit,
                CASE WHEN is_credit_note = 1 THEN net_amount ELSE 0 END as credit,
                payment_status,
                CASE WHEN is_credit_note = 1 THEN 'credit_note' ELSE 'invoice' END as type
         FROM wholesale_invoices
         WHERE party_id = ? AND is_deleted = 0 ${dateClause.replace('entry_date', 'invoice_date')}
         ORDER BY invoice_date ASC, created_at ASC`,
        [partyId, ...dateParams]
      );
      const receipts = await db.query(
        `SELECT id, receipt_no as ref_no, receipt_date as entry_date, 0 as debit, amount as credit, NULL as payment_status, 'receipt' as type
         FROM receipts
         WHERE party_id = ? ${dateClause.replace('entry_date', 'receipt_date')}
         ORDER BY receipt_date ASC, created_at ASC`,
        [partyId, ...dateParams]
      );
      return this._mergeLedger(invoices, receipts);
    }

    const invoices = (lsGet(LS_INVOICES) || [])
      .filter((i) => {
        if (i.party_id !== partyId || i.is_deleted) return false;
        if (dateFrom && i.invoice_date < dateFrom) return false;
        if (dateTo && i.invoice_date > dateTo) return false;
        return true;
      })
      .map((i) => ({
        id: i.id,
        ref_no: i.local_invoice_no,
        entry_date: i.invoice_date,
        debit: i.is_credit_note ? 0 : i.net_amount,
        credit: i.is_credit_note ? i.net_amount : 0,
        payment_status: i.payment_status,
        type: i.is_credit_note ? 'credit_note' : 'invoice',
      }));

    const receipts = (lsGet(LS_RECEIPTS) || [])
      .filter((r) => {
        if (r.party_id !== partyId) return false;
        if (dateFrom && r.receipt_date < dateFrom) return false;
        if (dateTo && r.receipt_date > dateTo) return false;
        return true;
      })
      .map((r) => ({ id: r.id, ref_no: r.receipt_no, entry_date: r.receipt_date, debit: 0, credit: r.amount, payment_status: null, type: 'receipt' }));

    return this._mergeLedger(invoices, receipts);
  },

  _mergeLedger(invoices, receipts) {
    const combined = [...invoices, ...receipts];
    combined.sort((a, b) => (a.entry_date || '').localeCompare(b.entry_date || ''));
    let running = 0;
    return combined.map((row) => {
      running += (row.debit || 0) - (row.credit || 0);
      return { ...row, running_balance: running };
    });
  },

  // ── Unpaid invoices for a party (for allocation UI) ──

  async getUnpaidInvoices(partyId) {
    if (isNative()) {
      return db.query(
        `SELECT id, local_invoice_no, invoice_date, net_amount, payment_amount,
                net_amount - payment_amount AS balance_due
         FROM wholesale_invoices
         WHERE party_id = ? AND payment_status != 'paid' AND is_deleted = 0 AND is_credit_note = 0
         ORDER BY invoice_date ASC`,
        [partyId]
      );
    }
    const invoices = lsGet(LS_INVOICES) || [];
    return invoices
      .filter((i) => i.party_id === partyId && i.payment_status !== 'paid' && !i.is_deleted && !i.is_credit_note)
      .map((i) => ({
        id: i.id,
        local_invoice_no: i.local_invoice_no,
        invoice_date: i.invoice_date,
        net_amount: i.net_amount,
        payment_amount: i.payment_amount || 0,
        balance_due: (i.net_amount || 0) - (i.payment_amount || 0),
      }))
      .sort((a, b) => a.invoice_date.localeCompare(b.invoice_date));
  },

  // ── Aging Report ──

  async getAgingData() {
    if (isNative()) {
      return db.query(
        `SELECT
           p.id, p.name, p.phone, p.category,
           p.outstanding_amount,
           COALESCE(SUM(CASE WHEN julianday('now') - julianday(wi.invoice_date) <= 30 THEN wi.net_amount - wi.payment_amount ELSE 0 END), 0) AS bucket_0_30,
           COALESCE(SUM(CASE WHEN julianday('now') - julianday(wi.invoice_date) BETWEEN 31 AND 60 THEN wi.net_amount - wi.payment_amount ELSE 0 END), 0) AS bucket_31_60,
           COALESCE(SUM(CASE WHEN julianday('now') - julianday(wi.invoice_date) BETWEEN 61 AND 90 THEN wi.net_amount - wi.payment_amount ELSE 0 END), 0) AS bucket_61_90,
           COALESCE(SUM(CASE WHEN julianday('now') - julianday(wi.invoice_date) > 90 THEN wi.net_amount - wi.payment_amount ELSE 0 END), 0) AS bucket_90_plus
         FROM parties p
         LEFT JOIN wholesale_invoices wi ON wi.party_id = p.id AND wi.payment_status != 'paid' AND wi.is_deleted = 0
         WHERE p.is_deleted = 0 AND p.outstanding_amount > 0
         GROUP BY p.id
         ORDER BY p.outstanding_amount DESC`
      );
    }

    // Browser: calculate buckets from unpaid invoices
    const parties = (lsGet(LS_PARTIES) || []).filter((p) => !p.is_deleted && p.outstanding_amount > 0);
    const invoices = (lsGet(LS_INVOICES) || []).filter((i) => !i.is_deleted && i.payment_status !== 'paid' && !i.is_credit_note);
    const today = Date.now();
    const daysDiff = (dateStr) => Math.floor((today - new Date(dateStr).getTime()) / 86400000);

    return parties.map((p) => {
      const unpaid = invoices.filter((i) => i.party_id === p.id);
      let bucket_0_30 = 0, bucket_31_60 = 0, bucket_61_90 = 0, bucket_90_plus = 0;
      for (const inv of unpaid) {
        const balance = (inv.net_amount || 0) - (inv.payment_amount || 0);
        const days = daysDiff(inv.invoice_date);
        if (days <= 30) bucket_0_30 += balance;
        else if (days <= 60) bucket_31_60 += balance;
        else if (days <= 90) bucket_61_90 += balance;
        else bucket_90_plus += balance;
      }
      return {
        id: p.id,
        name: p.name,
        phone: p.phone || '',
        category: p.category || 'B',
        outstanding_amount: p.outstanding_amount,
        bucket_0_30,
        bucket_31_60,
        bucket_61_90,
        bucket_90_plus,
      };
    });
  },

  // ── Next Receipt No ──

  async getNextReceiptNo() {
    if (isNative()) {
      const rows = await db.query('SELECT COUNT(*) as count FROM receipts');
      const count = (rows[0]?.count || 0) + 1;
      return `RCP-${String(count).padStart(4, '0')}`;
    }
    const count = parseInt(localStorage.getItem('medsync:receipt_counter') || '0') + 1;
    localStorage.setItem('medsync:receipt_counter', String(count));
    return `RCP-${String(count).padStart(4, '0')}`;
  },
};
