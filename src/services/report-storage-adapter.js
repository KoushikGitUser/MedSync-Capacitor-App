import { db } from './db';

function isNative() { return db.isReady(); }

// localStorage keys reused from other adapters
const LS_SALES = 'medsync:sales';
const LS_SALE_ITEMS = 'medsync:sale_items';
const LS_PURCHASES = 'medsync:purchases';
const LS_SUPPLIERS = 'medsync:suppliers';
const LS_CUSTOMERS = 'medsync:customers';
const LS_BATCHES = 'medsync:medicine_batches';
const LS_MEDICINES = 'medsync:medicines';
const LS_W_INVOICES = 'medsync:wholesale_invoices';
const LS_PARTIES = 'medsync:parties';
const LS_RECEIPTS = 'medsync:receipts';
const LS_SALESMEN = 'medsync:salesmen';

function lsGet(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/** Filter to rows within date range (comparing ISO date strings). */
function inRange(isoDate, from, to) {
  if (!isoDate) return false;
  const d = isoDate.slice(0, 10); // YYYY-MM-DD
  return d >= from && d <= to;
}

export const reportStorageAdapter = {
  // ── Daily Sales ──────────────────────────────────────────────────────

  async getDailySales(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT * FROM v_daily_sales
         WHERE sale_date BETWEEN ? AND ?
         ORDER BY sale_date DESC`,
        [from, to]
      );
    }

    // Browser: aggregate from localStorage sales
    const sales = lsGet(LS_SALES).filter(
      (s) => !s.is_deleted && !s.is_return && inRange(s.sale_date, from, to)
    );
    const returns_ = lsGet(LS_SALES).filter(
      (s) => !s.is_deleted && s.is_return && inRange(s.sale_date, from, to)
    );

    const byDate = {};
    for (const s of sales) {
      const d = s.sale_date.slice(0, 10);
      if (!byDate[d]) byDate[d] = { sale_date: d, total_bills: 0, total_sales: 0, total_returns: 0, total_gst: 0 };
      byDate[d].total_bills += 1;
      byDate[d].total_sales += s.net_amount || 0;
      byDate[d].total_gst += (s.cgst_amount || 0) + (s.sgst_amount || 0) + (s.igst_amount || 0);
    }
    for (const s of returns_) {
      const d = s.sale_date.slice(0, 10);
      if (!byDate[d]) byDate[d] = { sale_date: d, total_bills: 0, total_sales: 0, total_returns: 0, total_gst: 0 };
      byDate[d].total_returns += s.net_amount || 0;
    }

    return Object.values(byDate)
      .map((r) => ({ ...r, net_sales: r.total_sales - r.total_returns }))
      .sort((a, b) => b.sale_date.localeCompare(a.sale_date));
  },

  // ── Monthly Sales ─────────────────────────────────────────────────────

  async getMonthlySales(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT
           strftime('%Y-%m', sale_date) AS month,
           COUNT(CASE WHEN is_return=0 THEN 1 END) AS total_bills,
           COALESCE(SUM(CASE WHEN is_return=0 THEN net_amount ELSE 0 END), 0) AS total_sales,
           COALESCE(SUM(CASE WHEN is_return=1 THEN net_amount ELSE 0 END), 0) AS total_returns,
           COALESCE(SUM(cgst_amount + sgst_amount + igst_amount), 0) AS total_gst
         FROM sales
         WHERE is_deleted=0 AND sale_date BETWEEN ? AND ?
         GROUP BY month
         ORDER BY month DESC`,
        [from, to]
      );
    }

    const sales = lsGet(LS_SALES).filter(
      (s) => !s.is_deleted && inRange(s.sale_date, from, to)
    );
    const byMonth = {};
    for (const s of sales) {
      const m = s.sale_date.slice(0, 7); // YYYY-MM
      if (!byMonth[m]) byMonth[m] = { month: m, total_bills: 0, total_sales: 0, total_returns: 0, total_gst: 0 };
      if (!s.is_return) {
        byMonth[m].total_bills += 1;
        byMonth[m].total_sales += s.net_amount || 0;
      } else {
        byMonth[m].total_returns += s.net_amount || 0;
      }
      byMonth[m].total_gst += (s.cgst_amount || 0) + (s.sgst_amount || 0) + (s.igst_amount || 0);
    }
    return Object.values(byMonth).sort((a, b) => b.month.localeCompare(a.month));
  },

  // ── Profit Report ─────────────────────────────────────────────────────

  async getProfitReport(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT
           DATE(s.sale_date) AS sale_date,
           COALESCE(SUM(si.total_amount), 0) AS revenue,
           COALESCE(SUM(si.qty * mb.purchase_rate), 0) AS cost,
           COALESCE(SUM(si.total_amount) - SUM(si.qty * mb.purchase_rate), 0) AS profit
         FROM sale_items si
         JOIN sales s ON si.sale_id = s.id
         JOIN medicine_batches mb ON si.batch_id = mb.id
         WHERE s.is_deleted=0 AND s.is_return=0
           AND s.sale_date BETWEEN ? AND ?
         GROUP BY DATE(s.sale_date)
         ORDER BY sale_date DESC`,
        [from, to]
      );
    }

    const sales = lsGet(LS_SALES).filter(
      (s) => !s.is_deleted && !s.is_return && inRange(s.sale_date, from, to)
    );
    const saleItems = lsGet(LS_SALE_ITEMS);
    const batches = lsGet(LS_BATCHES);
    const batchMap = Object.fromEntries(batches.map((b) => [b.id, b]));
    const saleIds = new Set(sales.map((s) => s.id));

    const byDate = {};
    for (const si of saleItems) {
      if (!saleIds.has(si.sale_id)) continue;
      const sale = sales.find((s) => s.id === si.sale_id);
      const d = (sale?.sale_date || '').slice(0, 10);
      if (!d) continue;
      if (!byDate[d]) byDate[d] = { sale_date: d, revenue: 0, cost: 0, profit: 0 };
      const batch = batchMap[si.batch_id] || {};
      byDate[d].revenue += si.total_amount || 0;
      byDate[d].cost += (si.qty || 0) * (batch.purchase_rate || 0);
    }
    return Object.values(byDate)
      .map((r) => ({ ...r, profit: r.revenue - r.cost }))
      .sort((a, b) => b.sale_date.localeCompare(a.sale_date));
  },

  // ── Purchase Report ───────────────────────────────────────────────────

  async getPurchaseReport(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT
           p.invoice_date,
           p.invoice_no,
           s.name AS supplier_name,
           p.net_amount AS total_amount,
           p.payment_status
         FROM purchases p
         LEFT JOIN suppliers s ON p.supplier_id = s.id
         WHERE p.is_deleted=0 AND p.is_return=0
           AND p.invoice_date BETWEEN ? AND ?
         ORDER BY p.invoice_date DESC`,
        [from, to]
      );
    }

    const purchases = lsGet(LS_PURCHASES).filter(
      (p) => !p.is_deleted && !p.is_return && inRange(p.invoice_date, from, to)
    );
    const suppliers = lsGet(LS_SUPPLIERS);
    const supplierMap = Object.fromEntries(suppliers.map((s) => [s.id, s]));

    return purchases
      .map((p) => ({
        invoice_date: p.invoice_date,
        invoice_no: p.invoice_no,
        supplier_name: supplierMap[p.supplier_id]?.name || '',
        total_amount: p.net_amount || 0,
        payment_status: p.payment_status,
      }))
      .sort((a, b) => b.invoice_date.localeCompare(a.invoice_date));
  },

  // ── Expiry Report ─────────────────────────────────────────────────────

  async getExpiryReport() {
    if (isNative()) {
      return db.query(
        `SELECT
           m.name,
           mb.batch_no,
           mb.expiry_date,
           mb.stock_qty,
           mb.mrp
         FROM medicine_batches mb
         JOIN medicines m ON mb.medicine_id = m.id
         WHERE mb.is_deleted=0 AND mb.is_active=1
           AND mb.stock_qty > 0
           AND mb.expiry_date <= date('now', '+90 days')
         ORDER BY mb.expiry_date ASC`
      );
    }

    const now = new Date();
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() + 90);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    const todayStr = now.toISOString().slice(0, 10);

    const batches = lsGet(LS_BATCHES).filter(
      (b) =>
        !b.is_deleted &&
        b.is_active &&
        b.stock_qty > 0 &&
        b.expiry_date &&
        b.expiry_date.slice(0, 10) <= cutoffStr
    );
    const medicines = lsGet(LS_MEDICINES);
    const medMap = Object.fromEntries(medicines.map((m) => [m.id, m]));

    return batches
      .map((b) => ({
        name: medMap[b.medicine_id]?.name || '',
        batch_no: b.batch_no,
        expiry_date: b.expiry_date,
        stock_qty: b.stock_qty,
        mrp: b.mrp,
      }))
      .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
  },

  // ── GSTR-1 ────────────────────────────────────────────────────────────

  async getGSTR1(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT
           si.hsn_code,
           si.gst_percent,
           SUM(si.qty) AS total_qty,
           COALESCE(SUM(si.total_amount - si.cgst_amount - si.sgst_amount - si.igst_amount), 0) AS taxable_value,
           COALESCE(SUM(si.cgst_amount), 0) AS cgst,
           COALESCE(SUM(si.sgst_amount), 0) AS sgst,
           COALESCE(SUM(si.igst_amount), 0) AS igst,
           COALESCE(SUM(si.total_amount), 0) AS total
         FROM sale_items si
         JOIN sales s ON si.sale_id = s.id
         WHERE s.is_deleted=0 AND s.is_return=0
           AND s.sale_date BETWEEN ? AND ?
         GROUP BY si.hsn_code, si.gst_percent
         ORDER BY si.hsn_code`,
        [from, to]
      );
    }

    const sales = lsGet(LS_SALES).filter(
      (s) => !s.is_deleted && !s.is_return && inRange(s.sale_date, from, to)
    );
    const saleIds = new Set(sales.map((s) => s.id));
    const saleItems = lsGet(LS_SALE_ITEMS).filter((si) => saleIds.has(si.sale_id));

    const grouped = {};
    for (const si of saleItems) {
      const key = `${si.hsn_code || ''}__${si.gst_percent || 0}`;
      if (!grouped[key]) {
        grouped[key] = {
          hsn_code: si.hsn_code || '',
          gst_percent: si.gst_percent || 0,
          total_qty: 0,
          taxable_value: 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          total: 0,
        };
      }
      grouped[key].total_qty += si.qty || 0;
      grouped[key].cgst += si.cgst_amount || 0;
      grouped[key].sgst += si.sgst_amount || 0;
      grouped[key].igst += si.igst_amount || 0;
      grouped[key].total += si.total_amount || 0;
      grouped[key].taxable_value +=
        (si.total_amount || 0) - (si.cgst_amount || 0) - (si.sgst_amount || 0) - (si.igst_amount || 0);
    }
    return Object.values(grouped).sort((a, b) => a.hsn_code.localeCompare(b.hsn_code));
  },

  // ── GSTR-3B ───────────────────────────────────────────────────────────

  async getGSTR3B(from, to) {
    if (isNative()) {
      const [outward] = await db.query(
        `SELECT
           'Outward Supplies (Sales)' AS type,
           COALESCE(SUM(si.total_amount - si.cgst_amount - si.sgst_amount - si.igst_amount), 0) AS taxable_value,
           COALESCE(SUM(si.cgst_amount), 0) AS cgst,
           COALESCE(SUM(si.sgst_amount), 0) AS sgst,
           COALESCE(SUM(si.igst_amount), 0) AS igst,
           COALESCE(SUM(si.cgst_amount + si.sgst_amount + si.igst_amount), 0) AS total_gst
         FROM sale_items si
         JOIN sales s ON si.sale_id = s.id
         WHERE s.is_deleted=0 AND s.is_return=0
           AND s.sale_date BETWEEN ? AND ?`,
        [from, to]
      );
      const [inward] = await db.query(
        `SELECT
           'Input Tax Credit (Purchases)' AS type,
           COALESCE(SUM(pi.taxable_amount), 0) AS taxable_value,
           COALESCE(SUM(pi.cgst_amount), 0) AS cgst,
           COALESCE(SUM(pi.sgst_amount), 0) AS sgst,
           COALESCE(SUM(pi.igst_amount), 0) AS igst,
           COALESCE(SUM(pi.cgst_amount + pi.sgst_amount + pi.igst_amount), 0) AS total_gst
         FROM purchase_items pi
         JOIN purchases p ON pi.purchase_id = p.id
         WHERE p.is_deleted=0 AND p.is_return=0
           AND p.invoice_date BETWEEN ? AND ?`,
        [from, to]
      );
      return [outward, inward].filter(Boolean);
    }

    // Browser fallback
    const sales = lsGet(LS_SALES).filter(
      (s) => !s.is_deleted && !s.is_return && inRange(s.sale_date, from, to)
    );
    const saleIds = new Set(sales.map((s) => s.id));
    const saleItems = lsGet(LS_SALE_ITEMS).filter((si) => saleIds.has(si.sale_id));

    const purchases = lsGet(LS_PURCHASES).filter(
      (p) => !p.is_deleted && !p.is_return && inRange(p.invoice_date, from, to)
    );

    let outCGST = 0, outSGST = 0, outIGST = 0, outTaxable = 0;
    for (const si of saleItems) {
      outCGST += si.cgst_amount || 0;
      outSGST += si.sgst_amount || 0;
      outIGST += si.igst_amount || 0;
      outTaxable += (si.total_amount || 0) - (si.cgst_amount || 0) - (si.sgst_amount || 0) - (si.igst_amount || 0);
    }

    let inCGST = 0, inSGST = 0, inIGST = 0, inTaxable = 0;
    for (const p of purchases) {
      inCGST += p.cgst_amount || 0;
      inSGST += p.sgst_amount || 0;
      inIGST += p.igst_amount || 0;
      inTaxable += p.taxable_amount || ((p.net_amount || 0) - (p.cgst_amount || 0) - (p.sgst_amount || 0) - (p.igst_amount || 0));
    }

    return [
      {
        type: 'Outward Supplies (Sales)',
        taxable_value: outTaxable,
        cgst: outCGST,
        sgst: outSGST,
        igst: outIGST,
        total_gst: outCGST + outSGST + outIGST,
      },
      {
        type: 'Input Tax Credit (Purchases)',
        taxable_value: inTaxable,
        cgst: inCGST,
        sgst: inSGST,
        igst: inIGST,
        total_gst: inCGST + inSGST + inIGST,
      },
    ];
  },

  // ── Schedule H1 ───────────────────────────────────────────────────────

  async getScheduleH1(from, to) {
    if (isNative()) {
      // View includes both H1 and X — filter to H1 only
      return db.query(
        `SELECT * FROM v_schedule_h1_register
         WHERE schedule_type = 'H1' AND sale_date BETWEEN ? AND ?
         ORDER BY sale_date DESC`,
        [from, to]
      );
    }
    return this._getScheduleRegister(from, to, 'H1');
  },

  // ── Schedule X ────────────────────────────────────────────────────────

  async getScheduleX(from, to) {
    if (isNative()) {
      // patient_name / prescriber_name are on sales (s), not sale_items (si)
      return db.query(
        `SELECT
           DATE(s.sale_date) AS sale_date,
           s.local_invoice_no AS invoice_no,
           m.name AS medicine_name,
           si.batch_no,
           si.qty,
           s.patient_name,
           s.prescriber_name
         FROM sale_items si
         JOIN sales s ON si.sale_id = s.id
         JOIN medicines m ON si.medicine_id = m.id
         WHERE s.is_deleted=0 AND si.schedule_type = 'X'
           AND s.sale_date BETWEEN ? AND ?
         ORDER BY s.sale_date DESC`,
        [from, to]
      );
    }
    return this._getScheduleRegister(from, to, 'X');
  },

  /** Browser helper for schedule registers. */
  async _getScheduleRegister(from, to, scheduleType) {
    const sales = lsGet(LS_SALES).filter(
      (s) => !s.is_deleted && !s.is_return && inRange(s.sale_date, from, to)
    );
    const saleIds = new Set(sales.map((s) => s.id));
    const saleMap = Object.fromEntries(sales.map((s) => [s.id, s]));
    const saleItems = lsGet(LS_SALE_ITEMS).filter(
      (si) => saleIds.has(si.sale_id) && si.schedule_type === scheduleType
    );
    const medicines = lsGet(LS_MEDICINES);
    const medMap = Object.fromEntries(medicines.map((m) => [m.id, m]));

    return saleItems
      .map((si) => {
        const sale = saleMap[si.sale_id] || {};
        return {
          sale_date: (sale.sale_date || '').slice(0, 10),
          invoice_no: sale.local_invoice_no || sale.invoice_no || '',
          medicine_name: medMap[si.medicine_id]?.name || si.medicine_name || '',
          batch_no: si.batch_no || '',
          qty: si.qty || 0,
          patient_name: si.patient_name || sale.patient_name || '',
          prescriber_name: si.prescriber_name || sale.prescriber_name || '',
        };
      })
      .sort((a, b) => b.sale_date.localeCompare(a.sale_date));
  },

  // ── Sales Register ────────────────────────────────────────────────────

  async getSalesRegister(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT
           DATE(s.sale_date) AS sale_date,
           s.local_invoice_no AS invoice_no,
           COALESCE(s.customer_name, 'Walk-in') AS customer_name,
           s.payment_mode,
           COUNT(si.id) AS items_count,
           s.subtotal AS gross_amount,
           s.discount_amount,
           s.net_amount
         FROM sales s
         LEFT JOIN sale_items si ON si.sale_id = s.id
         WHERE s.is_deleted=0 AND s.is_return=0
           AND s.sale_date BETWEEN ? AND ?
         GROUP BY s.id
         ORDER BY s.sale_date DESC`,
        [from, to]
      );
    }

    const sales = lsGet(LS_SALES).filter(
      (s) => !s.is_deleted && !s.is_return && inRange(s.sale_date, from, to)
    );
    const saleItems = lsGet(LS_SALE_ITEMS);
    const itemsBySale = {};
    for (const si of saleItems) {
      if (!itemsBySale[si.sale_id]) itemsBySale[si.sale_id] = 0;
      itemsBySale[si.sale_id] += 1;
    }

    return sales
      .map((s) => ({
        sale_date: (s.sale_date || '').slice(0, 10),
        invoice_no: s.local_invoice_no || s.invoice_no || '',
        customer_name: s.customer_name || 'Walk-in',
        payment_mode: s.payment_mode || '',
        items_count: itemsBySale[s.id] || 0,
        gross_amount: s.subtotal || s.net_amount || 0,
        discount_amount: s.discount_amount || 0,
        net_amount: s.net_amount || 0,
      }))
      .sort((a, b) => b.sale_date.localeCompare(a.sale_date));
  },

  // ── Medicine Sales ─────────────────────────────────────────────────────

  async getMedicineSalesReport(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT
           m.name AS medicine_name,
           m.category,
           SUM(si.qty) AS qty_sold,
           COALESCE(SUM(si.total_amount), 0) AS revenue,
           COALESCE(SUM(si.total_amount) - SUM(si.qty * mb.purchase_rate), 0) AS profit
         FROM sale_items si
         JOIN sales s ON si.sale_id = s.id
         JOIN medicines m ON si.medicine_id = m.id
         LEFT JOIN medicine_batches mb ON si.batch_id = mb.id
         WHERE s.is_deleted=0 AND s.is_return=0
           AND s.sale_date BETWEEN ? AND ?
         GROUP BY si.medicine_id
         ORDER BY qty_sold DESC`,
        [from, to]
      );
    }

    const sales = lsGet(LS_SALES).filter(
      (s) => !s.is_deleted && !s.is_return && inRange(s.sale_date, from, to)
    );
    const saleIds = new Set(sales.map((s) => s.id));
    const saleItems = lsGet(LS_SALE_ITEMS).filter((si) => saleIds.has(si.sale_id));
    const medicines = lsGet(LS_MEDICINES);
    const medMap = Object.fromEntries(medicines.map((m) => [m.id, m]));
    const batches = lsGet(LS_BATCHES);
    const batchMap = Object.fromEntries(batches.map((b) => [b.id, b]));

    const grouped = {};
    for (const si of saleItems) {
      const medId = si.medicine_id;
      if (!grouped[medId]) {
        const med = medMap[medId] || {};
        grouped[medId] = {
          medicine_name: med.name || si.medicine_name || '',
          category: med.category || '',
          qty_sold: 0,
          revenue: 0,
          cost: 0,
        };
      }
      const batch = batchMap[si.batch_id] || {};
      grouped[medId].qty_sold += si.qty || 0;
      grouped[medId].revenue += si.total_amount || 0;
      grouped[medId].cost += (si.qty || 0) * (batch.purchase_rate || 0);
    }

    return Object.values(grouped)
      .map((r) => ({ ...r, profit: r.revenue - r.cost }))
      .sort((a, b) => b.qty_sold - a.qty_sold);
  },

  // ── Low Stock Report ──────────────────────────────────────────────────

  async getLowStockReport() {
    if (isNative()) {
      return db.query(
        `SELECT
           m.name,
           m.category,
           m.manufacturer,
           COALESCE(SUM(mb.stock_qty), 0) AS current_stock,
           COALESCE((SELECT sas.min_stock_qty FROM stock_alert_settings sas WHERE sas.medicine_id = m.id), 10) AS min_stock
         FROM medicines m
         LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id AND mb.is_deleted=0 AND mb.is_active=1
         WHERE m.is_active=1 AND m.is_deleted=0
         GROUP BY m.id
         HAVING current_stock <= min_stock
         ORDER BY current_stock ASC`
      );
    }

    const medicines = lsGet(LS_MEDICINES).filter((m) => m.is_active && !m.is_deleted);
    const batches = lsGet(LS_BATCHES).filter((b) => !b.is_deleted && b.is_active);

    const stockByMed = {};
    for (const b of batches) {
      if (!stockByMed[b.medicine_id]) stockByMed[b.medicine_id] = 0;
      stockByMed[b.medicine_id] += b.stock_qty || 0;
    }

    return medicines
      .map((m) => ({
        name: m.name,
        category: m.category || '',
        manufacturer: m.manufacturer || '',
        current_stock: stockByMed[m.id] || 0,
        min_stock: 10,
      }))
      .filter((m) => m.current_stock <= m.min_stock)
      .sort((a, b) => a.current_stock - b.current_stock);
  },

  // ── Supplier Outstanding ───────────────────────────────────────────────

  async getSupplierOutstanding() {
    if (isNative()) {
      return db.query(
        `SELECT name, phone, outstanding_amount
         FROM suppliers
         WHERE is_deleted=0 AND outstanding_amount > 0
         ORDER BY outstanding_amount DESC`
      );
    }
    return lsGet(LS_SUPPLIERS)
      .filter((s) => !s.is_deleted && (s.outstanding_amount || 0) > 0)
      .map((s) => ({ name: s.name, phone: s.phone, outstanding_amount: s.outstanding_amount }))
      .sort((a, b) => b.outstanding_amount - a.outstanding_amount);
  },

  // ── Customer Outstanding ──────────────────────────────────────────────

  async getCustomerOutstanding() {
    if (isNative()) {
      return db.query(
        `SELECT name, phone, outstanding_amount
         FROM customers
         WHERE is_deleted=0 AND outstanding_amount > 0
         ORDER BY outstanding_amount DESC`
      );
    }
    return lsGet(LS_CUSTOMERS)
      .filter((c) => !c.is_deleted && (c.outstanding_amount || 0) > 0)
      .map((c) => ({ name: c.name, phone: c.phone, outstanding_amount: c.outstanding_amount }))
      .sort((a, b) => b.outstanding_amount - a.outstanding_amount);
  },

  // ── Wholesale: Party Sales ────────────────────────────────────────────

  async getPartySales(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT
           p.name as party_name,
           COUNT(wi.id) as invoice_count,
           COALESCE(SUM(wi.net_amount), 0) as total_sales,
           COALESCE(SUM(wi.cgst_amount + wi.sgst_amount + wi.igst_amount), 0) as total_gst,
           p.outstanding_amount as outstanding
         FROM parties p
         LEFT JOIN wholesale_invoices wi ON wi.party_id = p.id AND wi.is_deleted = 0 AND wi.is_credit_note = 0
           AND wi.invoice_date BETWEEN ? AND ?
         WHERE p.is_deleted = 0
         GROUP BY p.id
         HAVING invoice_count > 0
         ORDER BY total_sales DESC`,
        [from, to]
      );
    }
    const invoices = (lsGet(LS_W_INVOICES) || []).filter((i) => !i.is_deleted && !i.is_credit_note && inRange(i.invoice_date, from, to));
    const parties = lsGet(LS_PARTIES) || [];
    const pMap = Object.fromEntries(parties.map((p) => [p.id, p]));
    const grouped = {};
    for (const inv of invoices) {
      if (!grouped[inv.party_id]) {
        const party = pMap[inv.party_id] || {};
        grouped[inv.party_id] = { party_name: party.name || '', invoice_count: 0, total_sales: 0, total_gst: 0, outstanding: party.outstanding_amount || 0 };
      }
      grouped[inv.party_id].invoice_count += 1;
      grouped[inv.party_id].total_sales += inv.net_amount || 0;
      grouped[inv.party_id].total_gst += (inv.cgst_amount || 0) + (inv.sgst_amount || 0) + (inv.igst_amount || 0);
    }
    return Object.values(grouped).sort((a, b) => b.total_sales - a.total_sales);
  },

  // ── Wholesale: Aging ──────────────────────────────────────────────────

  async getPartyOutstandingAging() {
    if (isNative()) {
      return db.query(
        `SELECT
           p.name,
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
    const parties = (lsGet(LS_PARTIES) || []).filter((p) => !p.is_deleted && p.outstanding_amount > 0);
    const invoices = lsGet(LS_W_INVOICES) || [];
    const now = Date.now();
    const MS_PER_DAY = 86400000;

    return parties.map((p) => {
      const unpaid = invoices.filter(
        (i) => i.party_id === p.id && !i.is_deleted && i.payment_status !== 'paid'
      );
      let b0 = 0, b31 = 0, b61 = 0, b90 = 0;
      for (const inv of unpaid) {
        const days = Math.floor((now - new Date(inv.invoice_date).getTime()) / MS_PER_DAY);
        const bal = (inv.net_amount || 0) - (inv.payment_amount || 0);
        if (days <= 30) b0 += bal;
        else if (days <= 60) b31 += bal;
        else if (days <= 90) b61 += bal;
        else b90 += bal;
      }
      return { name: p.name, outstanding_amount: p.outstanding_amount, bucket_0_30: b0, bucket_31_60: b31, bucket_61_90: b61, bucket_90_plus: b90 };
    });
  },

  // ── Wholesale: Collection Report ──────────────────────────────────────

  async getCollectionReport(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT r.receipt_date, r.receipt_no, p.name as party_name, r.payment_mode, r.amount
         FROM receipts r
         LEFT JOIN parties p ON r.party_id = p.id
         WHERE r.receipt_date BETWEEN ? AND ?
         ORDER BY r.receipt_date DESC`,
        [from, to]
      );
    }
    const receipts = (lsGet(LS_RECEIPTS) || []).filter((r) => inRange(r.receipt_date, from, to));
    const parties = lsGet(LS_PARTIES) || [];
    const pMap = Object.fromEntries(parties.map((p) => [p.id, p]));
    return receipts.map((r) => ({ receipt_date: r.receipt_date, receipt_no: r.receipt_no, party_name: pMap[r.party_id]?.name || '', payment_mode: r.payment_mode, amount: r.amount }))
      .sort((a, b) => b.receipt_date.localeCompare(a.receipt_date));
  },

  // ── Wholesale: GSTR-1 B2B ─────────────────────────────────────────────

  async getWholesaleGSTR1(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT p.name as party_name, p.gstin, wi.local_invoice_no as invoice_no, wi.invoice_date,
                wi.net_amount - wi.cgst_amount - wi.sgst_amount - wi.igst_amount as taxable_value,
                wi.cgst_amount as cgst, wi.sgst_amount as sgst, wi.igst_amount as igst, wi.net_amount as total
         FROM wholesale_invoices wi
         LEFT JOIN parties p ON wi.party_id = p.id
         WHERE wi.is_deleted = 0 AND wi.is_credit_note = 0
           AND wi.invoice_date BETWEEN ? AND ?
         ORDER BY wi.invoice_date DESC`,
        [from, to]
      );
    }
    const invoices = (lsGet(LS_W_INVOICES) || []).filter((i) => !i.is_deleted && !i.is_credit_note && inRange(i.invoice_date, from, to));
    const parties = lsGet(LS_PARTIES) || [];
    const pMap = Object.fromEntries(parties.map((p) => [p.id, p]));
    return invoices.map((i) => ({
      party_name: pMap[i.party_id]?.name || '',
      gstin: pMap[i.party_id]?.gstin || '',
      invoice_no: i.local_invoice_no,
      invoice_date: i.invoice_date,
      taxable_value: (i.net_amount || 0) - (i.cgst_amount || 0) - (i.sgst_amount || 0) - (i.igst_amount || 0),
      cgst: i.cgst_amount || 0,
      sgst: i.sgst_amount || 0,
      igst: i.igst_amount || 0,
      total: i.net_amount || 0,
    })).sort((a, b) => b.invoice_date.localeCompare(a.invoice_date));
  },

  // ── Wholesale: GSTR CDN (Credit/Debit Notes) ─────────────────────────

  async getWholesaleCDN(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT
           'C' as note_type,
           wi.local_invoice_no as note_no,
           wi.invoice_date as note_date,
           COALESCE(orig.local_invoice_no, '') as original_invoice_no,
           COALESCE(orig.invoice_date, '') as original_invoice_date,
           p.name as party_name,
           COALESCE(p.gstin, '') as gstin,
           wi.net_amount - wi.cgst_amount - wi.sgst_amount - wi.igst_amount as taxable_value,
           wi.cgst_amount as cgst,
           wi.sgst_amount as sgst,
           wi.igst_amount as igst,
           wi.net_amount as note_value
         FROM wholesale_invoices wi
         LEFT JOIN parties p ON wi.party_id = p.id
         LEFT JOIN wholesale_invoices orig ON wi.original_invoice_id = orig.id
         WHERE wi.is_deleted = 0 AND wi.is_credit_note = 1
           AND wi.invoice_date BETWEEN ? AND ?
         ORDER BY wi.invoice_date DESC`,
        [from, to]
      );
    }
    const invoices = lsGet(LS_W_INVOICES) || [];
    const parties = lsGet(LS_PARTIES) || [];
    const pMap = Object.fromEntries(parties.map((p) => [p.id, p]));
    const invMap = Object.fromEntries(invoices.map((i) => [i.id, i]));
    return invoices
      .filter((i) => i.is_credit_note && !i.is_deleted && inRange(i.invoice_date, from, to))
      .map((i) => {
        const party = pMap[i.party_id] || {};
        const orig = i.original_invoice_id ? (invMap[i.original_invoice_id] || {}) : {};
        const taxable = (i.net_amount || 0) - (i.cgst_amount || 0) - (i.sgst_amount || 0) - (i.igst_amount || 0);
        return {
          note_type: 'C',
          note_no: i.local_invoice_no,
          note_date: i.invoice_date,
          original_invoice_no: orig.local_invoice_no || '',
          original_invoice_date: orig.invoice_date || '',
          party_name: party.name || '',
          gstin: party.gstin || '',
          taxable_value: taxable,
          cgst: i.cgst_amount || 0,
          sgst: i.sgst_amount || 0,
          igst: i.igst_amount || 0,
          note_value: i.net_amount || 0,
        };
      })
      .sort((a, b) => b.note_date.localeCompare(a.note_date));
  },

  // ── Wholesale: Salesman Performance ──────────────────────────────────

  async getSalesmanPerformance(from, to) {
    if (isNative()) {
      return db.query(
        `SELECT
           COALESCE(sm.name, 'Unassigned') as salesman_name,
           COUNT(wi.id) as invoice_count,
           COALESCE(SUM(wi.net_amount), 0) as total_sales,
           COALESCE(SUM(r.amount), 0) as total_collection
         FROM wholesale_invoices wi
         LEFT JOIN parties p ON wi.party_id = p.id
         LEFT JOIN salesmen sm ON p.salesman_id = sm.id
         LEFT JOIN receipts r ON r.party_id = wi.party_id AND r.receipt_date BETWEEN ? AND ?
         WHERE wi.is_deleted = 0 AND wi.is_credit_note = 0 AND wi.invoice_date BETWEEN ? AND ?
         GROUP BY sm.id
         ORDER BY total_sales DESC`,
        [from, to, from, to]
      );
    }
    // Browser: simplified aggregation
    const invoices = (lsGet(LS_W_INVOICES) || []).filter((i) => !i.is_deleted && !i.is_credit_note && inRange(i.invoice_date, from, to));
    const parties = lsGet(LS_PARTIES) || [];
    const salesmen = lsGet(LS_SALESMEN) || [];
    const pMap = Object.fromEntries(parties.map((p) => [p.id, p]));
    const sMap = Object.fromEntries(salesmen.map((s) => [s.id, s]));
    const grouped = {};
    for (const inv of invoices) {
      const party = pMap[inv.party_id] || {};
      const salesmanId = party.salesman_id || '__unassigned__';
      const salesmanName = party.salesman_id ? (sMap[party.salesman_id]?.name || 'Unknown') : 'Unassigned';
      if (!grouped[salesmanId]) grouped[salesmanId] = { salesman_name: salesmanName, invoice_count: 0, total_sales: 0, total_collection: 0 };
      grouped[salesmanId].invoice_count += 1;
      grouped[salesmanId].total_sales += inv.net_amount || 0;
    }
    return Object.values(grouped).sort((a, b) => b.total_sales - a.total_sales);
  },

  // ── Wholesale: Party Statement ────────────────────────────────────────

  async getPartyStatement(partyId, from, to) {
    if (isNative()) {
      const invoices = await db.query(
        `SELECT local_invoice_no as ref_no, invoice_date as entry_date,
                CASE WHEN is_credit_note = 0 THEN net_amount ELSE 0 END as debit,
                CASE WHEN is_credit_note = 1 THEN net_amount ELSE 0 END as credit,
                CASE WHEN is_credit_note = 1 THEN 'credit_note' ELSE 'invoice' END as type
         FROM wholesale_invoices WHERE party_id = ? AND is_deleted = 0 AND invoice_date BETWEEN ? AND ?
         ORDER BY invoice_date ASC`,
        [partyId, from, to]
      );
      const receipts = await db.query(
        `SELECT receipt_no as ref_no, receipt_date as entry_date, 0 as debit, amount as credit, 'receipt' as type
         FROM receipts WHERE party_id = ? AND receipt_date BETWEEN ? AND ?
         ORDER BY receipt_date ASC`,
        [partyId, from, to]
      );
      const combined = [...invoices, ...receipts].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
      let running = 0;
      return combined.map((r) => { running += (r.debit || 0) - (r.credit || 0); return { ...r, running_balance: running }; });
    }
    const invoices = (lsGet(LS_W_INVOICES) || []).filter((i) => i.party_id === partyId && !i.is_deleted && inRange(i.invoice_date, from, to));
    const receipts = (lsGet(LS_RECEIPTS) || []).filter((r) => r.party_id === partyId && inRange(r.receipt_date, from, to));
    const combined = [
      ...invoices.map((i) => ({
        ref_no: i.local_invoice_no,
        entry_date: i.invoice_date,
        debit: i.is_credit_note ? 0 : i.net_amount,
        credit: i.is_credit_note ? i.net_amount : 0,
        type: i.is_credit_note ? 'credit_note' : 'invoice',
      })),
      ...receipts.map((r) => ({ ref_no: r.receipt_no, entry_date: r.receipt_date, debit: 0, credit: r.amount, type: 'receipt' })),
    ].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    let running = 0;
    return combined.map((r) => { running += (r.debit || 0) - (r.credit || 0); return { ...r, running_balance: running }; });
  },

  // ── Stock Valuation ───────────────────────────────────────────────────

  async getStockValuation() {
    if (isNative()) {
      return db.query(
        `SELECT
           m.name,
           m.manufacturer,
           COALESCE(SUM(mb.stock_qty), 0) AS total_stock,
           COALESCE(SUM(mb.stock_qty * mb.purchase_rate), 0) AS cost_value,
           COALESCE(SUM(mb.stock_qty * mb.mrp), 0) AS mrp_value
         FROM medicines m
         LEFT JOIN medicine_batches mb
           ON m.id = mb.medicine_id
           AND mb.is_deleted=0
           AND mb.is_active=1
           AND mb.stock_qty > 0
         WHERE m.is_active=1 AND m.is_deleted=0
         GROUP BY m.id
         HAVING total_stock > 0
         ORDER BY m.name`
      );
    }

    const medicines = lsGet(LS_MEDICINES).filter((m) => m.is_active && !m.is_deleted);
    const batches = lsGet(LS_BATCHES).filter((b) => !b.is_deleted && b.is_active && b.stock_qty > 0);

    const medMap = {};
    for (const m of medicines) {
      medMap[m.id] = { name: m.name, manufacturer: m.manufacturer || '', total_stock: 0, cost_value: 0, mrp_value: 0 };
    }
    for (const b of batches) {
      if (!medMap[b.medicine_id]) continue;
      medMap[b.medicine_id].total_stock += b.stock_qty || 0;
      medMap[b.medicine_id].cost_value += (b.stock_qty || 0) * (b.purchase_rate || 0);
      medMap[b.medicine_id].mrp_value += (b.stock_qty || 0) * (b.mrp || 0);
    }

    return Object.values(medMap)
      .filter((m) => m.total_stock > 0)
      .sort((a, b) => a.name.localeCompare(b.name));
  },
};
