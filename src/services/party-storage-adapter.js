import { db } from './db';

function isNative() { return db.isReady(); }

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

function matchesSearch(party, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  const fields = [party.name, party.contact_person, party.phone, party.drug_license_no, party.gstin];
  return fields.some((f) => f && f.toLowerCase().includes(q));
}

export const partyStorageAdapter = {
  // ── Search & List ──

  async searchParties(query, { page = 1, limit = 20 } = {}) {
    if (isNative()) {
      const baseWhere = 'is_active = 1 AND is_deleted = 0';
      let countSql, dataSql;
      const params = [];

      if (query && query.trim()) {
        const q = `%${query.trim()}%`;
        countSql = `SELECT COUNT(*) as count FROM parties WHERE ${baseWhere} AND (name LIKE ? COLLATE NOCASE OR phone LIKE ? OR drug_license_no LIKE ? COLLATE NOCASE OR gstin LIKE ?)`;
        dataSql = `SELECT * FROM parties WHERE ${baseWhere} AND (name LIKE ? COLLATE NOCASE OR phone LIKE ? OR drug_license_no LIKE ? COLLATE NOCASE OR gstin LIKE ?) ORDER BY name COLLATE NOCASE LIMIT ? OFFSET ?`;
        params.push(q, q, q, q);
      } else {
        countSql = `SELECT COUNT(*) as count FROM parties WHERE ${baseWhere}`;
        dataSql = `SELECT * FROM parties WHERE ${baseWhere} ORDER BY name COLLATE NOCASE LIMIT ? OFFSET ?`;
      }

      const offset = (page - 1) * limit;
      const countParams = query && query.trim() ? [params[0], params[1], params[2], params[3]] : [];
      const countRows = await db.query(countSql, countParams);
      const totalCount = countRows[0]?.count || 0;

      const dataParams = [...(query && query.trim() ? params : []), limit, offset];
      const parties = await db.query(dataSql, dataParams);

      return { parties, totalCount };
    }

    // Browser fallback
    const all = (lsGet(LS_PARTIES) || []).filter((p) => p.is_active && !p.is_deleted);
    let filtered = all.filter((p) => matchesSearch(p, query));
    filtered.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

    const totalCount = filtered.length;
    const offset = (page - 1) * limit;
    const parties = filtered.slice(offset, offset + limit);

    return { parties, totalCount };
  },

  // ── All Active (for dropdowns) ──

  async getAllActiveParties() {
    if (isNative()) {
      return db.query('SELECT * FROM parties WHERE is_active = 1 AND is_deleted = 0 ORDER BY name COLLATE NOCASE');
    }
    const all = lsGet(LS_PARTIES) || [];
    return all
      .filter((p) => p.is_active && !p.is_deleted)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  },

  // ── Single Party ──

  async getPartyById(id) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM parties WHERE id = ? AND is_deleted = 0', [id]);
      return rows[0] || null;
    }
    const parties = lsGet(LS_PARTIES) || [];
    return parties.find((p) => p.id === id && !p.is_deleted) || null;
  },

  // ── CRUD ──

  async createParty(data) {
    if (isNative()) {
      const fields = [
        'id', 'name', 'contact_person', 'phone', 'email', 'drug_license_no',
        'gstin', 'state', 'state_code', 'address', 'city', 'pincode',
        'category', 'credit_limit', 'credit_days', 'salesman_id', 'beat_id',
        'outstanding_amount', 'is_active', 'is_deleted', 'created_at', 'updated_at', 'sync_status',
      ];
      const placeholders = fields.map(() => '?').join(', ');
      const values = fields.map((f) => data[f] ?? null);
      await db.run(`INSERT INTO parties (${fields.join(', ')}) VALUES (${placeholders})`, values);
      return;
    }
    const parties = lsGet(LS_PARTIES) || [];
    parties.push(data);
    lsSet(LS_PARTIES, parties);
  },

  async updateParty(id, fields) {
    if (isNative()) {
      const keys = Object.keys(fields);
      const setClause = keys.map((k) => `${k} = ?`).join(', ');
      const values = [...keys.map((k) => fields[k]), id];
      await db.run(`UPDATE parties SET ${setClause} WHERE id = ?`, values);
      return;
    }
    const parties = lsGet(LS_PARTIES) || [];
    const idx = parties.findIndex((p) => p.id === id);
    if (idx !== -1) {
      parties[idx] = { ...parties[idx], ...fields };
      lsSet(LS_PARTIES, parties);
    }
  },

  async deleteParty(id) {
    const now = new Date().toISOString();
    await this.updateParty(id, { is_deleted: 1, is_active: 0, updated_at: now });
  },

  // ── Wholesale Dashboard ──

  async getWholesaleDashboardStats() {
    const today = new Date().toISOString().slice(0, 10);
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterday = d.toISOString().slice(0, 10);

    if (isNative()) {
      const [totalOutstanding, todayStats, yesterdayStats, pendingOrders, topDebtors] = await Promise.all([
        db.query('SELECT COALESCE(SUM(outstanding_amount), 0) AS total FROM parties WHERE is_deleted = 0 AND is_active = 1'),
        db.query(
          `SELECT COUNT(*) AS invoice_count, COALESCE(SUM(net_amount), 0) AS invoice_total
           FROM wholesale_invoices
           WHERE invoice_date = ? AND is_deleted = 0 AND is_credit_note = 0`,
          [today]
        ),
        db.query(
          `SELECT COALESCE(SUM(net_amount), 0) AS invoice_total
           FROM wholesale_invoices
           WHERE invoice_date = ? AND is_deleted = 0 AND is_credit_note = 0`,
          [yesterday]
        ),
        db.query(
          `SELECT COUNT(*) as pending_count, COALESCE(SUM(total_amount),0) as pending_total
           FROM sales_orders WHERE status IN ('draft','confirmed')`
        ),
        db.query(
          `SELECT id, name, phone, category, outstanding_amount
           FROM parties
           WHERE is_deleted = 0 AND outstanding_amount > 0
           ORDER BY outstanding_amount DESC
           LIMIT 5`
        ),
      ]);
      return {
        totalOutstanding: totalOutstanding[0]?.total || 0,
        todayInvoiceCount: todayStats[0]?.invoice_count || 0,
        todayInvoiceTotal: todayStats[0]?.invoice_total || 0,
        yesterdayInvoiceTotal: yesterdayStats[0]?.invoice_total || 0,
        pendingOrderCount: pendingOrders[0]?.pending_count || 0,
        pendingOrderTotal: pendingOrders[0]?.pending_total || 0,
        topDebtors: topDebtors || [],
      };
    }

    // Browser fallback
    const parties = (lsGet(LS_PARTIES) || []).filter((p) => !p.is_deleted && p.is_active);
    const invoices = JSON.parse(localStorage.getItem('medsync:wholesale_invoices') || '[]');
    const orders = JSON.parse(localStorage.getItem('medsync:sales_orders') || '[]');

    const totalOutstanding = parties.reduce((s, p) => s + (p.outstanding_amount || 0), 0);
    const todayInvoices = invoices.filter((i) => i.invoice_date === today && !i.is_deleted && !i.is_credit_note);
    const yesterdayInvoices = invoices.filter((i) => i.invoice_date === yesterday && !i.is_deleted && !i.is_credit_note);
    const todayInvoiceCount = todayInvoices.length;
    const todayInvoiceTotal = todayInvoices.reduce((s, i) => s + (i.net_amount || 0), 0);
    const yesterdayInvoiceTotal = yesterdayInvoices.reduce((s, i) => s + (i.net_amount || 0), 0);
    const pendingOrders = orders.filter((o) => o.status === 'draft' || o.status === 'confirmed');
    const pendingOrderCount = pendingOrders.length;
    const pendingOrderTotal = pendingOrders.reduce((s, o) => s + (o.total_amount || 0), 0);
    const topDebtors = parties
      .filter((p) => p.outstanding_amount > 0)
      .sort((a, b) => b.outstanding_amount - a.outstanding_amount)
      .slice(0, 5)
      .map((p) => ({ id: p.id, name: p.name, phone: p.phone || '', category: p.category || 'B', outstanding_amount: p.outstanding_amount }));

    return { totalOutstanding, todayInvoiceCount, todayInvoiceTotal, yesterdayInvoiceTotal, pendingOrderCount, pendingOrderTotal, topDebtors };
  },

  // ── Outstanding Aging ──

  async getOutstandingAging() {
    if (isNative()) {
      const rows = await db.query(
        `SELECT
          COALESCE(SUM(CASE WHEN julianday('now')-julianday(invoice_date) <= 30
            THEN net_amount ELSE 0 END),0) as d0_30,
          COALESCE(SUM(CASE WHEN julianday('now')-julianday(invoice_date) BETWEEN 31 AND 60
            THEN net_amount ELSE 0 END),0) as d31_60,
          COALESCE(SUM(CASE WHEN julianday('now')-julianday(invoice_date) BETWEEN 61 AND 90
            THEN net_amount ELSE 0 END),0) as d61_90,
          COALESCE(SUM(CASE WHEN julianday('now')-julianday(invoice_date) > 90
            THEN net_amount ELSE 0 END),0) as d90plus
        FROM wholesale_invoices
        WHERE is_deleted=0 AND is_credit_note=0
          AND payment_status IN ('unpaid','partial')`
      );
      return rows[0] || { d0_30: 0, d31_60: 0, d61_90: 0, d90plus: 0 };
    }

    // Browser fallback
    const invoices = JSON.parse(localStorage.getItem('medsync:wholesale_invoices') || '[]');
    const now = Date.now();
    const MS_PER_DAY = 86400000;
    const result = { d0_30: 0, d31_60: 0, d61_90: 0, d90plus: 0 };

    for (const inv of invoices) {
      if (inv.is_deleted || inv.is_credit_note) continue;
      if (inv.payment_status !== 'unpaid' && inv.payment_status !== 'partial') continue;
      // BUG FIX: use outstanding balance (net_amount - payment_amount), not full net_amount.
      // Partial invoices had inflated aging because fully-paid portion was included.
      const balance = (inv.net_amount || 0) - (inv.payment_amount || 0);
      if (balance <= 0) continue;
      const days = Math.floor((now - new Date(inv.invoice_date).getTime()) / MS_PER_DAY);
      if (days <= 30) result.d0_30 += balance;
      else if (days <= 60) result.d31_60 += balance;
      else if (days <= 90) result.d61_90 += balance;
      else result.d90plus += balance;
    }
    return result;
  },

  // ── Collections vs Invoicing (last 7 days) ──

  async getCollectionsVsInvoicing() {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      days.push(d.toISOString().slice(0, 10));
    }

    if (isNative()) {
      const [invRows, colRows] = await Promise.all([
        db.query(
          `SELECT date(invoice_date) as day, COALESCE(SUM(net_amount),0) as invoiced
           FROM wholesale_invoices
           WHERE is_deleted=0 AND is_credit_note=0
             AND date(invoice_date) >= date('now','-6 days')
           GROUP BY day`
        ),
        db.query(
          `SELECT date(receipt_date) as day, COALESCE(SUM(amount),0) as collected
           FROM receipts
           WHERE date(receipt_date) >= date('now','-6 days')
           GROUP BY day`
        ),
      ]);
      const invMap = Object.fromEntries(invRows.map((r) => [r.day, r.invoiced]));
      const colMap = Object.fromEntries(colRows.map((r) => [r.day, r.collected]));
      return days.map((d) => ({ day: d, invoiced: invMap[d] || 0, collected: colMap[d] || 0 }));
    }

    const cutoff = days[0];
    const invoices = JSON.parse(localStorage.getItem('medsync:wholesale_invoices') || '[]');
    const receipts = JSON.parse(localStorage.getItem('medsync:receipts') || '[]');
    const invMap = {}, colMap = {};
    for (const i of invoices) {
      if (i.is_deleted || i.is_credit_note) continue;
      const d = (i.invoice_date || '').slice(0, 10);
      if (d >= cutoff) invMap[d] = (invMap[d] || 0) + (i.net_amount || 0);
    }
    for (const r of receipts) {
      const d = (r.receipt_date || '').slice(0, 10);
      if (d >= cutoff) colMap[d] = (colMap[d] || 0) + (r.amount || 0);
    }
    return days.map((d) => ({ day: d, invoiced: invMap[d] || 0, collected: colMap[d] || 0 }));
  },

  // ── Salesman Performance MTD ──

  async getSalesmanPerformanceMTD() {
    if (isNative()) {
      return db.query(
        `SELECT sm.name AS salesman_name, sm.target_amount,
           COUNT(wi.id) AS invoice_count,
           COALESCE(SUM(wi.net_amount), 0) AS total_sales
         FROM salesmen sm
         LEFT JOIN parties p ON p.salesman_id = sm.id
         LEFT JOIN wholesale_invoices wi ON wi.party_id = p.id
           AND wi.is_deleted=0 AND wi.is_credit_note=0
           AND date(wi.invoice_date) >= date('now','start of month')
         WHERE sm.is_active=1
         GROUP BY sm.id
         ORDER BY total_sales DESC`
      );
    }

    const salesmen = JSON.parse(localStorage.getItem('medsync:salesmen') || '[]').filter((s) => s.is_active);
    const parties = (lsGet(LS_PARTIES) || []);
    const invoices = JSON.parse(localStorage.getItem('medsync:wholesale_invoices') || '[]');
    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

    const pMap = Object.fromEntries(parties.map((p) => [p.id, p]));
    return salesmen.map((sm) => {
      const partyIds = new Set(parties.filter((p) => p.salesman_id === sm.id).map((p) => p.id));
      const smInvoices = invoices.filter(
        (i) => !i.is_deleted && !i.is_credit_note && partyIds.has(i.party_id) && (i.invoice_date || '').slice(0, 10) >= monthStart
      );
      return {
        salesman_name: sm.name,
        target_amount: sm.target_amount || 0,
        invoice_count: smInvoices.length,
        total_sales: smInvoices.reduce((s, i) => s + (i.net_amount || 0), 0),
      };
    }).sort((a, b) => b.total_sales - a.total_sales);
  },

  // ── Party Weekly Trend (top 3 parties, 4 weeks) ──

  async getPartyWeeklyTrend() {
    if (isNative()) {
      // Get top 3 parties by last-28-day sales
      const topRows = await db.query(
        `SELECT p.id, p.name, COALESCE(SUM(wi.net_amount),0) AS total
         FROM parties p
         JOIN wholesale_invoices wi ON wi.party_id = p.id
           AND wi.is_deleted=0 AND wi.is_credit_note=0
           AND date(wi.invoice_date) >= date('now','-27 days')
         WHERE p.is_deleted=0
         GROUP BY p.id ORDER BY total DESC LIMIT 3`
      );
      if (!topRows.length) return { parties: [], weeks: [] };

      const weekRows = await db.query(
        `SELECT p.name AS party_name,
           CASE
             WHEN date(wi.invoice_date) >= date('now','-6 days') THEN 'W4'
             WHEN date(wi.invoice_date) >= date('now','-13 days') THEN 'W3'
             WHEN date(wi.invoice_date) >= date('now','-20 days') THEN 'W2'
             ELSE 'W1'
           END AS week,
           COALESCE(SUM(wi.net_amount),0) AS total
         FROM wholesale_invoices wi
         JOIN parties p ON wi.party_id = p.id
         WHERE wi.is_deleted=0 AND wi.is_credit_note=0
           AND p.id IN (${topRows.map((_, i) => '?').join(',')})
           AND date(wi.invoice_date) >= date('now','-27 days')
         GROUP BY p.name, week`,
        topRows.map((r) => r.id)
      );

      const partyNames = topRows.map((r) => r.name);
      const weeks = ['W1','W2','W3','W4'];
      const data = weeks.map((w) => {
        const obj = { week: w };
        for (const name of partyNames) {
          const found = weekRows.find((r) => r.party_name === name && r.week === w);
          obj[name] = found?.total || 0;
        }
        return obj;
      });
      return { parties: partyNames, weeks: data };
    }

    // Browser fallback
    const invoices = JSON.parse(localStorage.getItem('medsync:wholesale_invoices') || '[]');
    const parties = (lsGet(LS_PARTIES) || []);
    const pMap = Object.fromEntries(parties.map((p) => [p.id, p]));
    const now = new Date();
    const cutoff = new Date(now); cutoff.setDate(cutoff.getDate() - 27);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    const recent = invoices.filter((i) => !i.is_deleted && !i.is_credit_note && (i.invoice_date || '').slice(0, 10) >= cutoffStr);
    const partyTotals = {};
    for (const inv of recent) {
      partyTotals[inv.party_id] = (partyTotals[inv.party_id] || 0) + (inv.net_amount || 0);
    }
    const top3Ids = Object.entries(partyTotals).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id);
    if (!top3Ids.length) return { parties: [], weeks: [] };

    const partyNames = top3Ids.map((id) => pMap[id]?.name || id);
    const getWeek = (dateStr) => {
      const daysAgo = Math.floor((now - new Date(dateStr)) / 86400000);
      if (daysAgo <= 6) return 'W4';
      if (daysAgo <= 13) return 'W3';
      if (daysAgo <= 20) return 'W2';
      return 'W1';
    };

    const weeks = ['W1','W2','W3','W4'];
    const acc = {};
    for (const inv of recent) {
      if (!top3Ids.includes(inv.party_id)) continue;
      const w = getWeek((inv.invoice_date || '').slice(0, 10));
      if (!acc[w]) acc[w] = {};
      const name = pMap[inv.party_id]?.name || inv.party_id;
      acc[w][name] = (acc[w][name] || 0) + (inv.net_amount || 0);
    }
    const data = weeks.map((w) => {
      const obj = { week: w };
      for (const name of partyNames) obj[name] = acc[w]?.[name] || 0;
      return obj;
    });
    return { parties: partyNames, weeks: data };
  },

  // ── Outstanding ──

  async updateOutstanding(id, amountChange) {
    if (isNative()) {
      await db.run(
        'UPDATE parties SET outstanding_amount = outstanding_amount + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
        [amountChange, new Date().toISOString(), id]
      );
      return;
    }
    const parties = lsGet(LS_PARTIES) || [];
    const idx = parties.findIndex((p) => p.id === id);
    if (idx !== -1) {
      parties[idx].outstanding_amount = (parties[idx].outstanding_amount || 0) + amountChange;
      parties[idx].updated_at = new Date().toISOString();
      lsSet(LS_PARTIES, parties);
    }
  },
};
