import { db } from './db';

function isNative() { return db.isReady(); }

const LS_SALES = 'medsync:sales';
const LS_SALE_ITEMS = 'medsync:sale_items';
const LS_STOCK_LOGS = 'medsync:stock_logs';
const LS_BATCHES = 'medsync:medicine_batches';
const LS_CUSTOMERS = 'medsync:customers';
const LS_PHARMACY = 'medsync:pharmacy';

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

function matchesSearch(sale, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  return (
    (sale.local_invoice_no && sale.local_invoice_no.toLowerCase().includes(q)) ||
    (sale.customer_name && sale.customer_name.toLowerCase().includes(q)) ||
    (sale.invoice_no && sale.invoice_no.toLowerCase().includes(q))
  );
}

function applyFilter(sale, filter) {
  switch (filter) {
    case 'cash':
      return sale.payment_mode === 'cash' && !sale.is_return;
    case 'upi':
      return sale.payment_mode === 'upi' && !sale.is_return;
    case 'card':
      return sale.payment_mode === 'card' && !sale.is_return;
    case 'credit':
      return sale.payment_mode === 'credit' && !sale.is_return;
    case 'returns':
      return sale.is_return === 1;
    default:
      return true;
  }
}

export const salesStorageAdapter = {
  // ── Search & List ──

  async searchSales(query, { filter = 'all', page = 1, limit = 20 } = {}) {
    if (isNative()) {
      let baseWhere = 's.is_deleted = 0';
      const params = [];

      switch (filter) {
        case 'cash':
          baseWhere += " AND s.payment_mode = 'cash' AND s.is_return = 0";
          break;
        case 'upi':
          baseWhere += " AND s.payment_mode = 'upi' AND s.is_return = 0";
          break;
        case 'card':
          baseWhere += " AND s.payment_mode = 'card' AND s.is_return = 0";
          break;
        case 'credit':
          baseWhere += " AND s.payment_mode = 'credit' AND s.is_return = 0";
          break;
        case 'returns':
          baseWhere += ' AND s.is_return = 1';
          break;
      }

      if (query && query.trim()) {
        const q = `%${query.trim()}%`;
        baseWhere += ' AND (s.local_invoice_no LIKE ? COLLATE NOCASE OR s.customer_name LIKE ? COLLATE NOCASE OR s.invoice_no LIKE ? COLLATE NOCASE)';
        params.push(q, q, q);
      }

      const countSql = `SELECT COUNT(*) as count FROM sales s WHERE ${baseWhere}`;
      const countRows = await db.query(countSql, params);
      const totalCount = countRows[0]?.count || 0;

      const offset = (page - 1) * limit;
      const dataSql = `SELECT s.* FROM sales s WHERE ${baseWhere} ORDER BY s.sale_date DESC, s.created_at DESC LIMIT ? OFFSET ?`;
      const sales = await db.query(dataSql, [...params, limit, offset]);

      return { sales, totalCount };
    }

    // Browser fallback
    const all = (lsGet(LS_SALES) || []).filter((s) => !s.is_deleted);
    let filtered = all.filter((s) => matchesSearch(s, query) && applyFilter(s, filter));
    filtered.sort((a, b) => (b.sale_date || '').localeCompare(a.sale_date || '') || (b.created_at || '').localeCompare(a.created_at || ''));

    const totalCount = filtered.length;
    const offset = (page - 1) * limit;
    const sales = filtered.slice(offset, offset + limit);

    return { sales, totalCount };
  },

  // ── Single Sale ──

  async getSaleById(id) {
    if (isNative()) {
      const rows = await db.query(
        'SELECT s.*, c.name as customer_name_joined, c.phone as customer_phone FROM sales s LEFT JOIN customers c ON s.customer_id = c.id WHERE s.id = ?',
        [id]
      );
      return rows[0] || null;
    }
    const sales = lsGet(LS_SALES) || [];
    const sale = sales.find((s) => s.id === id) || null;
    if (!sale) return null;
    if (sale.customer_id) {
      const customers = lsGet(LS_CUSTOMERS) || [];
      const customer = customers.find((c) => c.id === sale.customer_id);
      return { ...sale, customer_name_joined: customer?.name || '', customer_phone: customer?.phone || '' };
    }
    return sale;
  },

  // ── Sale Items ──

  async getSaleItems(saleId) {
    if (isNative()) {
      return db.query(
        'SELECT * FROM sale_items WHERE sale_id = ? ORDER BY created_at',
        [saleId]
      );
    }
    const items = lsGet(LS_SALE_ITEMS) || [];
    return items.filter((i) => i.sale_id === saleId);
  },

  // ── FIFO Batch (nearest-expiry with stock, not expired) ──

  async getFIFOBatch(medicineId) {
    if (isNative()) {
      const rows = await db.query(
        `SELECT mb.*, m.gst_percent, m.schedule_type, m.hsn_code
         FROM medicine_batches mb
         JOIN medicines m ON mb.medicine_id = m.id
         WHERE mb.medicine_id = ?
           AND mb.is_active = 1
           AND mb.is_deleted = 0
           AND mb.stock_qty > 0
           AND mb.expiry_date > date('now')
         ORDER BY mb.expiry_date ASC
         LIMIT 1`,
        [medicineId]
      );
      return rows[0] || null;
    }

    const batches = lsGet(LS_BATCHES) || [];
    const now = new Date().toISOString().slice(0, 10);
    const valid = batches
      .filter((b) =>
        b.medicine_id === medicineId &&
        b.is_active && !b.is_deleted &&
        b.stock_qty > 0 &&
        b.expiry_date > now
      )
      .sort((a, b) => (a.expiry_date || '').localeCompare(b.expiry_date || ''));

    if (valid.length === 0) return null;

    // Merge medicine info
    const medicines = JSON.parse(localStorage.getItem('medsync:medicines') || '[]');
    const med = medicines.find((m) => m.id === medicineId);
    return {
      ...valid[0],
      gst_percent: med?.gst_percent ?? 12,
      schedule_type: med?.schedule_type || 'NONE',
      hsn_code: med?.hsn_code || '',
    };
  },

  // ── All available batches for a medicine ──

  async getAvailableBatches(medicineId) {
    if (isNative()) {
      const rows = await db.query(
        `SELECT mb.*, m.gst_percent, m.schedule_type, m.hsn_code
         FROM medicine_batches mb
         JOIN medicines m ON mb.medicine_id = m.id
         WHERE mb.medicine_id = ?
           AND mb.is_active = 1
           AND mb.is_deleted = 0
           AND mb.stock_qty > 0
           AND mb.expiry_date > date('now')
         ORDER BY mb.expiry_date ASC`,
        [medicineId]
      );
      return rows;
    }

    const batches = lsGet(LS_BATCHES) || [];
    const now = new Date().toISOString().slice(0, 10);
    const valid = batches
      .filter((b) =>
        b.medicine_id === medicineId &&
        b.is_active && !b.is_deleted &&
        b.stock_qty > 0 &&
        b.expiry_date > now
      )
      .sort((a, b) => (a.expiry_date || '').localeCompare(b.expiry_date || ''));

    const medicines = JSON.parse(localStorage.getItem('medsync:medicines') || '[]');
    const med = medicines.find((m) => m.id === medicineId);
    return valid.map((b) => ({
      ...b,
      gst_percent: med?.gst_percent ?? 12,
      schedule_type: med?.schedule_type || 'NONE',
      hsn_code: med?.hsn_code || '',
    }));
  },

  // ── Get batch by ID (for stock re-verification) ──

  async getBatchById(batchId) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM medicine_batches WHERE id = ?', [batchId]);
      return rows[0] || null;
    }
    const batches = lsGet(LS_BATCHES) || [];
    return batches.find((b) => b.id === batchId) || null;
  },

  // ── Invoice Number ──

  async getNextInvoiceNumber() {
    if (isNative()) {
      const rows = await db.query('SELECT invoice_prefix, invoice_counter FROM pharmacy LIMIT 1');
      if (rows.length === 0) return { invoiceNo: 'INV-00001', newCounter: 1 };
      const prefix = rows[0].invoice_prefix || 'INV';
      const counter = (rows[0].invoice_counter || 0) + 1;
      return {
        invoiceNo: `${prefix}-${String(counter).padStart(5, '0')}`,
        newCounter: counter,
      };
    }

    // Browser fallback
    const pharmacy = lsGet(LS_PHARMACY);
    const prefix = pharmacy?.invoice_prefix || 'INV';
    const counter = (pharmacy?.invoice_counter || 0) + 1;
    return {
      invoiceNo: `${prefix}-${String(counter).padStart(5, '0')}`,
      newCounter: counter,
    };
  },

  // ── Atomic Sale Save ──

  async saveSaleTransaction(sale, saleItems, batchOps) {
    if (isNative()) {
      const statements = [];

      // 1. Insert sale record
      const sFields = [
        'id', 'invoice_no', 'local_invoice_no', 'customer_id', 'customer_name',
        'sale_date', 'subtotal', 'discount_amount', 'gst_amount', 'cgst_amount',
        'sgst_amount', 'igst_amount', 'round_off', 'net_amount', 'payment_mode',
        'payment_status', 'payment_amount', 'is_return', 'original_sale_id',
        'return_reason', 'has_schedule_h1', 'has_schedule_x', 'prescriber_name',
        'prescriber_address', 'prescriber_reg_no', 'patient_name', 'patient_address',
        'notes', 'is_deleted', 'is_edited', 'created_by', 'device_id',
        'created_at', 'updated_at', 'sync_status',
      ];
      statements.push({
        statement: `INSERT INTO sales (${sFields.join(', ')}) VALUES (${sFields.map(() => '?').join(', ')})`,
        values: sFields.map((f) => sale[f] ?? null),
      });

      // 2. Insert sale items
      for (const item of saleItems) {
        const iFields = [
          'id', 'sale_id', 'medicine_id', 'batch_id', 'medicine_name',
          'batch_no', 'expiry_date', 'hsn_code', 'schedule_type', 'qty',
          'mrp', 'selling_rate', 'discount_percent', 'discount_amount',
          'gst_percent', 'cgst_amount', 'sgst_amount', 'igst_amount',
          'total_amount', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO sale_items (${iFields.join(', ')}) VALUES (${iFields.map(() => '?').join(', ')})`,
          values: iFields.map((f) => item[f] ?? null),
        });
      }

      // 3. Decrement batch stock
      for (const op of batchOps) {
        statements.push({
          statement: 'UPDATE medicine_batches SET stock_qty = stock_qty - ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [op.qtyReduce, op.updatedAt, op.batchId],
        });
      }

      // 4. Stock logs
      for (const op of batchOps) {
        const lFields = [
          'id', 'medicine_id', 'batch_id', 'log_type', 'reference_type',
          'reference_id', 'qty_change', 'stock_before', 'stock_after',
          'reason', 'created_by', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO stock_logs (${lFields.join(', ')}) VALUES (${lFields.map(() => '?').join(', ')})`,
          values: lFields.map((f) => op.stockLog[f] ?? null),
        });
      }

      // 5. Update invoice counter
      statements.push({
        statement: 'UPDATE pharmacy SET invoice_counter = ?, updated_at = ? WHERE id = (SELECT id FROM pharmacy LIMIT 1)',
        values: [sale._newCounter, sale.updated_at],
      });

      // 6. Update customer outstanding for credit sales
      if (sale.customer_id && sale.payment_mode === 'credit') {
        statements.push({
          statement: 'UPDATE customers SET outstanding_amount = outstanding_amount + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [sale.net_amount, sale.updated_at, sale.customer_id],
        });
      }

      await db.executeTransaction(statements);
      return;
    }

    // Browser fallback
    try {
      // Sale record
      const sales = lsGet(LS_SALES) || [];
      const { _newCounter, ...saleRecord } = sale;
      sales.push(saleRecord);
      lsSet(LS_SALES, sales);

      // Sale items
      const existingItems = lsGet(LS_SALE_ITEMS) || [];
      existingItems.push(...saleItems);
      lsSet(LS_SALE_ITEMS, existingItems);

      // Decrement batch stock
      const batches = lsGet(LS_BATCHES) || [];
      for (const op of batchOps) {
        const idx = batches.findIndex((b) => b.id === op.batchId);
        if (idx !== -1) {
          batches[idx].stock_qty = Math.max(0, (batches[idx].stock_qty || 0) - op.qtyReduce);
          batches[idx].updated_at = op.updatedAt;
        }
      }
      lsSet(LS_BATCHES, batches);

      // Stock logs
      const existingLogs = lsGet(LS_STOCK_LOGS) || [];
      existingLogs.push(...batchOps.map((op) => op.stockLog));
      lsSet(LS_STOCK_LOGS, existingLogs);

      // Update invoice counter
      const pharmacy = lsGet(LS_PHARMACY);
      if (pharmacy) {
        pharmacy.invoice_counter = _newCounter;
        pharmacy.updated_at = sale.updated_at;
        lsSet(LS_PHARMACY, pharmacy);
      }

      // Customer outstanding for credit
      if (sale.customer_id && sale.payment_mode === 'credit') {
        const customers = lsGet(LS_CUSTOMERS) || [];
        const cIdx = customers.findIndex((c) => c.id === sale.customer_id);
        if (cIdx !== -1) {
          customers[cIdx].outstanding_amount = (customers[cIdx].outstanding_amount || 0) + sale.net_amount;
          customers[cIdx].updated_at = sale.updated_at;
          lsSet(LS_CUSTOMERS, customers);
        }
      }
    } catch (err) {
      console.error('[salesStorageAdapter] Browser save failed:', err);
      throw err;
    }
  },

  // ── Sales Return ──

  async saveSalesReturn(returnSale, returnItems, returnBatchOps) {
    if (isNative()) {
      const statements = [];

      // 1. Insert return sale record
      const sFields = [
        'id', 'invoice_no', 'local_invoice_no', 'customer_id', 'customer_name',
        'sale_date', 'subtotal', 'discount_amount', 'gst_amount', 'cgst_amount',
        'sgst_amount', 'igst_amount', 'round_off', 'net_amount', 'payment_mode',
        'payment_status', 'payment_amount', 'is_return', 'original_sale_id',
        'return_reason', 'has_schedule_h1', 'has_schedule_x', 'prescriber_name',
        'prescriber_address', 'prescriber_reg_no', 'patient_name', 'patient_address',
        'notes', 'is_deleted', 'is_edited', 'created_by', 'device_id',
        'created_at', 'updated_at', 'sync_status',
      ];
      statements.push({
        statement: `INSERT INTO sales (${sFields.join(', ')}) VALUES (${sFields.map(() => '?').join(', ')})`,
        values: sFields.map((f) => returnSale[f] ?? null),
      });

      // 2. Return items
      for (const item of returnItems) {
        const iFields = [
          'id', 'sale_id', 'medicine_id', 'batch_id', 'medicine_name',
          'batch_no', 'expiry_date', 'hsn_code', 'schedule_type', 'qty',
          'mrp', 'selling_rate', 'discount_percent', 'discount_amount',
          'gst_percent', 'cgst_amount', 'sgst_amount', 'igst_amount',
          'total_amount', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO sale_items (${iFields.join(', ')}) VALUES (${iFields.map(() => '?').join(', ')})`,
          values: iFields.map((f) => item[f] ?? null),
        });
      }

      // 3. Restore batch stock + stock logs
      for (const op of returnBatchOps) {
        statements.push({
          statement: 'UPDATE medicine_batches SET stock_qty = stock_qty + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [op.qtyRestore, op.updatedAt, op.batchId],
        });

        const lFields = [
          'id', 'medicine_id', 'batch_id', 'log_type', 'reference_type',
          'reference_id', 'qty_change', 'stock_before', 'stock_after',
          'reason', 'created_by', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO stock_logs (${lFields.join(', ')}) VALUES (${lFields.map(() => '?').join(', ')})`,
          values: lFields.map((f) => op.stockLog[f] ?? null),
        });
      }

      // 4. Decrement customer outstanding if credit
      if (returnSale.customer_id && returnSale.payment_mode === 'credit') {
        statements.push({
          statement: 'UPDATE customers SET outstanding_amount = outstanding_amount - ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [returnSale.net_amount, returnSale.updated_at, returnSale.customer_id],
        });
      }

      await db.executeTransaction(statements);
      return;
    }

    // Browser fallback
    try {
      const sales = lsGet(LS_SALES) || [];
      sales.push(returnSale);
      lsSet(LS_SALES, sales);

      const existingItems = lsGet(LS_SALE_ITEMS) || [];
      existingItems.push(...returnItems);
      lsSet(LS_SALE_ITEMS, existingItems);

      const batches = lsGet(LS_BATCHES) || [];
      for (const op of returnBatchOps) {
        const idx = batches.findIndex((b) => b.id === op.batchId);
        if (idx !== -1) {
          batches[idx].stock_qty = (batches[idx].stock_qty || 0) + op.qtyRestore;
          batches[idx].updated_at = op.updatedAt;
        }
      }
      lsSet(LS_BATCHES, batches);

      const existingLogs = lsGet(LS_STOCK_LOGS) || [];
      existingLogs.push(...returnBatchOps.map((op) => op.stockLog));
      lsSet(LS_STOCK_LOGS, existingLogs);

      if (returnSale.customer_id && returnSale.payment_mode === 'credit') {
        const customers = lsGet(LS_CUSTOMERS) || [];
        const cIdx = customers.findIndex((c) => c.id === returnSale.customer_id);
        if (cIdx !== -1) {
          customers[cIdx].outstanding_amount = Math.max(0, (customers[cIdx].outstanding_amount || 0) - returnSale.net_amount);
          customers[cIdx].updated_at = returnSale.updated_at;
          lsSet(LS_CUSTOMERS, customers);
        }
      }
    } catch (err) {
      console.error('[salesStorageAdapter] Browser return save failed:', err);
      throw err;
    }
  },

  // ── Daily Summary ──

  async getDailySummary(dateString) {
    if (isNative()) {
      const rows = await db.query(
        `SELECT
          COUNT(CASE WHEN is_return = 0 THEN 1 END) as bill_count,
          COUNT(CASE WHEN is_return = 1 THEN 1 END) as return_count,
          COALESCE(SUM(CASE WHEN is_return = 0 THEN net_amount ELSE 0 END), 0) as total_sales,
          COALESCE(SUM(CASE WHEN payment_mode = 'cash' AND is_return = 0 THEN net_amount ELSE 0 END), 0) as cash_total,
          COALESCE(SUM(CASE WHEN payment_mode = 'upi' AND is_return = 0 THEN net_amount ELSE 0 END), 0) as upi_total,
          COALESCE(SUM(CASE WHEN payment_mode = 'card' AND is_return = 0 THEN net_amount ELSE 0 END), 0) as card_total,
          COALESCE(SUM(CASE WHEN payment_mode = 'credit' AND is_return = 0 THEN net_amount ELSE 0 END), 0) as credit_total
        FROM sales
        WHERE date(sale_date) = ? AND is_deleted = 0`,
        [dateString]
      );
      return rows[0] || { bill_count: 0, return_count: 0, total_sales: 0, cash_total: 0, upi_total: 0, card_total: 0, credit_total: 0 };
    }

    // Browser fallback
    const all = (lsGet(LS_SALES) || []).filter(
      (s) => !s.is_deleted && s.sale_date && s.sale_date.startsWith(dateString)
    );

    let billCount = 0, returnCount = 0, totalSales = 0;
    let cashTotal = 0, upiTotal = 0, cardTotal = 0, creditTotal = 0;

    for (const s of all) {
      if (s.is_return) {
        returnCount++;
      } else {
        billCount++;
        totalSales += s.net_amount || 0;
        if (s.payment_mode === 'cash') cashTotal += s.net_amount || 0;
        else if (s.payment_mode === 'upi') upiTotal += s.net_amount || 0;
        else if (s.payment_mode === 'card') cardTotal += s.net_amount || 0;
        else if (s.payment_mode === 'credit') creditTotal += s.net_amount || 0;
      }
    }

    return { bill_count: billCount, return_count: returnCount, total_sales: totalSales, cash_total: cashTotal, upi_total: upiTotal, card_total: cardTotal, credit_total: creditTotal };
  },

  // ── Weekly Sales (7 data points) ──

  async getWeeklySales() {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d.toISOString().slice(0, 10));
    }

    if (isNative()) {
      const rows = await db.query(
        `SELECT date(sale_date) as day,
           COALESCE(SUM(CASE WHEN is_return=0 THEN net_amount ELSE 0 END),0) as total
         FROM sales
         WHERE date(sale_date) >= date('now','-6 days') AND is_deleted=0
         GROUP BY date(sale_date) ORDER BY day ASC`
      );
      const map = {};
      for (const r of rows) map[r.day] = r.total;
      return days.map((d) => map[d] || 0);
    }

    // Browser fallback
    const all = (lsGet(LS_SALES) || []).filter((s) => !s.is_deleted && !s.is_return);
    const map = {};
    for (const s of all) {
      const day = (s.sale_date || '').slice(0, 10);
      if (days.includes(day)) map[day] = (map[day] || 0) + (s.net_amount || 0);
    }
    return days.map((d) => map[d] || 0);
  },

  // ── Void/Delete ──

  async voidSale(id) {
    if (isNative()) {
      const now = new Date().toISOString();
      await db.run('UPDATE sales SET is_deleted = 1, updated_at = ? WHERE id = ?', [now, id]);
      return;
    }
    const sales = lsGet(LS_SALES) || [];
    const idx = sales.findIndex((s) => s.id === id);
    if (idx !== -1) {
      sales[idx].is_deleted = 1;
      sales[idx].updated_at = new Date().toISOString();
      lsSet(LS_SALES, sales);
    }
  },

  // ── Monthly Sales (configurable window, always returns exactly `days` data points) ──

  async getMonthlySales(days = 30) {
    const n = Math.max(1, Math.min(365, Number(days) || 30));
    const slots = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      slots.push(d.toISOString().slice(0, 10));
    }

    if (isNative()) {
      const rows = await db.query(
        `SELECT date(sale_date) as day,
           COALESCE(SUM(CASE WHEN is_return=0 THEN net_amount ELSE 0 END),0) as total
         FROM sales
         WHERE date(sale_date) >= date('now','-' || ? || ' days') AND is_deleted=0
         GROUP BY date(sale_date) ORDER BY day ASC`,
        [n - 1]
      );
      const map = {};
      for (const r of rows) map[r.day] = r.total;
      return slots.map((d) => ({ day: d, total: map[d] || 0 }));
    }

    // Browser fallback
    const slotSet = new Set(slots);
    const all = (lsGet(LS_SALES) || []).filter((s) => !s.is_deleted && !s.is_return);
    const map = {};
    for (const s of all) {
      const day = (s.sale_date || '').slice(0, 10);
      if (slotSet.has(day)) map[day] = (map[day] || 0) + (s.net_amount || 0);
    }
    return slots.map((d) => ({ day: d, total: map[d] || 0 }));
  },

  // ── Top N Medicines This Week ──

  async getTopMedicines(limit = 5) {
    const n = Math.max(1, Math.min(50, Number(limit) || 5));
    if (isNative()) {
      return db.query(
        `SELECT si.medicine_name as name,
           SUM(si.qty) as total_qty,
           SUM(si.total_amount) as total_revenue
         FROM sale_items si
         JOIN sales s ON si.sale_id = s.id
         WHERE date(s.sale_date) >= date('now','-6 days')
           AND s.is_deleted=0 AND s.is_return=0
         GROUP BY si.medicine_name
         ORDER BY total_revenue DESC
         LIMIT ?`,
        [n]
      );
    }

    // Browser fallback
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 6);
    const cutoffStr = cutoff.toISOString().slice(0, 10);

    const sales = (lsGet(LS_SALES) || []).filter(
      (s) => !s.is_deleted && !s.is_return && (s.sale_date || '').slice(0, 10) >= cutoffStr
    );
    const saleIds = new Set(sales.map((s) => s.id));

    const items = (lsGet(LS_SALE_ITEMS) || []).filter((i) => saleIds.has(i.sale_id));
    const agg = {};
    for (const item of items) {
      const name = item.medicine_name || '';
      if (!agg[name]) agg[name] = { name, total_qty: 0, total_revenue: 0 };
      agg[name].total_qty += item.qty || 0;
      agg[name].total_revenue += item.total_amount || 0;
    }
    return Object.values(agg)
      .sort((a, b) => b.total_revenue - a.total_revenue)
      .slice(0, n);
  },

  // ── Profit MTD ──

  async getProfitMTD() {
    if (isNative()) {
      const rows = await db.query(
        `SELECT
           COALESCE(SUM(si.total_amount - si.cgst_amount - si.sgst_amount - si.igst_amount), 0) AS revenue,
           COALESCE(SUM(si.qty * mb.purchase_rate), 0) AS cost
         FROM sale_items si
         JOIN sales s ON si.sale_id = s.id
         LEFT JOIN medicine_batches mb ON si.batch_id = mb.id
         WHERE s.is_deleted=0 AND s.is_return=0
           AND date(s.sale_date) >= date('now','start of month')`
      );
      const r = rows[0] || { revenue: 0, cost: 0 };
      return { revenue: r.revenue, cost: r.cost, profit: r.revenue - r.cost };
    }

    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

    const sales = (lsGet(LS_SALES) || []).filter(
      (s) => !s.is_deleted && !s.is_return && (s.sale_date || '').slice(0, 10) >= monthStart
    );
    const saleIds = new Set(sales.map((s) => s.id));
    const items = (lsGet(LS_SALE_ITEMS) || []).filter((i) => saleIds.has(i.sale_id));
    const batchMap = Object.fromEntries((lsGet(LS_BATCHES) || []).map((b) => [b.id, b]));

    let revenue = 0, cost = 0;
    for (const si of items) {
      // Use taxable revenue (ex-GST) so it is comparable to ex-GST purchase_rate cost
      const taxable = (si.total_amount || 0) - (si.cgst_amount || 0) - (si.sgst_amount || 0) - (si.igst_amount || 0);
      revenue += taxable;
      cost += (si.qty || 0) * (batchMap[si.batch_id]?.purchase_rate || 0);
    }
    return { revenue, cost, profit: revenue - cost };
  },

  // ── Month-to-Date Summary ──

  async getMonthlySummaryMTD() {
    if (isNative()) {
      const rows = await db.query(
        `SELECT
           COUNT(CASE WHEN date(sale_date) >= date('now','start of month') AND is_return=0 THEN 1 END) AS bills_mtd,
           COALESCE(SUM(CASE WHEN date(sale_date) >= date('now','start of month') AND is_return=0 THEN net_amount ELSE 0 END), 0) AS revenue_mtd,
           COUNT(CASE WHEN date(sale_date) >= date('now','-1 month','start of month')
             AND date(sale_date) <= date('now','-1 month') AND is_return=0 THEN 1 END) AS bills_lm_same,
           COALESCE(SUM(CASE WHEN date(sale_date) >= date('now','-1 month','start of month')
             AND date(sale_date) <= date('now','-1 month') AND is_return=0 THEN net_amount ELSE 0 END), 0) AS revenue_lm_same
         FROM sales WHERE is_deleted=0`
      );
      const r = rows[0] || {};
      const bills = r.bills_mtd || 0;
      return {
        bills_mtd: bills,
        revenue_mtd: r.revenue_mtd || 0,
        avg_bill: bills > 0 ? Math.round((r.revenue_mtd || 0) / bills) : 0,
        bills_lm_same: r.bills_lm_same || 0,
        revenue_lm_same: r.revenue_lm_same || 0,
      };
    }

    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const todayStr = now.toISOString().slice(0, 10);
    const lmNow = new Date(now); lmNow.setMonth(lmNow.getMonth() - 1);
    const lmStart = `${lmNow.getFullYear()}-${String(lmNow.getMonth() + 1).padStart(2, '0')}-01`;
    const lmSame = lmNow.toISOString().slice(0, 10);

    const all = (lsGet(LS_SALES) || []).filter((s) => !s.is_deleted && !s.is_return);
    let bills_mtd = 0, revenue_mtd = 0, bills_lm_same = 0, revenue_lm_same = 0;
    for (const s of all) {
      const d = (s.sale_date || '').slice(0, 10);
      if (d >= monthStart && d <= todayStr) { bills_mtd++; revenue_mtd += s.net_amount || 0; }
      if (d >= lmStart && d <= lmSame) { bills_lm_same++; revenue_lm_same += s.net_amount || 0; }
    }
    return {
      bills_mtd,
      revenue_mtd,
      avg_bill: bills_mtd > 0 ? Math.round(revenue_mtd / bills_mtd) : 0,
      bills_lm_same,
      revenue_lm_same,
    };
  },

  // ── Customer Credit Summary ──

  async getCustomerCreditSummary() {
    if (isNative()) {
      const rows = await db.query(
        `SELECT COUNT(*) as count, COALESCE(SUM(outstanding_amount), 0) as total
         FROM customers WHERE is_deleted=0 AND outstanding_amount > 0`
      );
      return rows[0] || { count: 0, total: 0 };
    }
    const customers = (lsGet(LS_CUSTOMERS) || []).filter(
      (c) => !c.is_deleted && (c.outstanding_amount || 0) > 0
    );
    return {
      count: customers.length,
      total: customers.reduce((s, c) => s + (c.outstanding_amount || 0), 0),
    };
  },

  // ── Customers ──

  async searchCustomers(query, limit = 10) {
    if (isNative()) {
      if (!query || !query.trim()) {
        return db.query('SELECT * FROM customers WHERE is_deleted = 0 ORDER BY name COLLATE NOCASE LIMIT ?', [limit]);
      }
      const q = `%${query.trim()}%`;
      return db.query(
        'SELECT * FROM customers WHERE is_deleted = 0 AND (name LIKE ? COLLATE NOCASE OR phone LIKE ?) ORDER BY name COLLATE NOCASE LIMIT ?',
        [q, q, limit]
      );
    }

    const all = (lsGet(LS_CUSTOMERS) || []).filter((c) => !c.is_deleted);
    if (!query || !query.trim()) return all.slice(0, limit);
    const q = query.toLowerCase();
    return all.filter((c) =>
      c.name.toLowerCase().includes(q) || (c.phone && c.phone.includes(q))
    ).slice(0, limit);
  },

  async createCustomer(data) {
    if (isNative()) {
      const fields = ['id', 'name', 'phone', 'address', 'credit_limit', 'outstanding_amount', 'is_deleted', 'created_at', 'updated_at', 'sync_status'];
      await db.run(
        `INSERT INTO customers (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => data[f] ?? null)
      );
      return;
    }
    const customers = lsGet(LS_CUSTOMERS) || [];
    customers.push(data);
    lsSet(LS_CUSTOMERS, customers);
  },

  async updateCustomer(id, data) {
    if (isNative()) {
      await db.run(
        'UPDATE customers SET name = ?, phone = ?, address = ?, credit_limit = ?, updated_at = ?, sync_status = 0 WHERE id = ?',
        [data.name, data.phone ?? null, data.address ?? null, data.credit_limit ?? 0, data.updated_at, id]
      );
      return;
    }
    const customers = lsGet(LS_CUSTOMERS) || [];
    const idx = customers.findIndex((c) => c.id === id);
    if (idx !== -1) {
      customers[idx] = { ...customers[idx], ...data };
      lsSet(LS_CUSTOMERS, customers);
    }
  },

  async deleteCustomer(id, updatedAt) {
    if (isNative()) {
      await db.run('UPDATE customers SET is_deleted = 1, updated_at = ?, sync_status = 0 WHERE id = ?', [updatedAt, id]);
      return;
    }
    const customers = lsGet(LS_CUSTOMERS) || [];
    const idx = customers.findIndex((c) => c.id === id);
    if (idx !== -1) {
      customers[idx].is_deleted = 1;
      customers[idx].updated_at = updatedAt;
      lsSet(LS_CUSTOMERS, customers);
    }
  },

  async getAllCustomers({ page = 1, limit = 20 } = {}) {
    if (isNative()) {
      const countRows = await db.query('SELECT COUNT(*) as count FROM customers WHERE is_deleted = 0');
      const totalCount = countRows[0]?.count || 0;
      const offset = (page - 1) * limit;
      const rows = await db.query(
        'SELECT * FROM customers WHERE is_deleted = 0 ORDER BY name COLLATE NOCASE LIMIT ? OFFSET ?',
        [limit, offset]
      );
      return { customers: rows, totalCount };
    }
    const all = (lsGet(LS_CUSTOMERS) || []).filter((c) => !c.is_deleted);
    all.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return { customers: all.slice((page - 1) * limit, page * limit), totalCount: all.length };
  },

  async getCustomerById(id) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM customers WHERE id = ?', [id]);
      return rows[0] || null;
    }
    const customers = lsGet(LS_CUSTOMERS) || [];
    return customers.find((c) => c.id === id) || null;
  },

  // ── Recent Prescribers (for Schedule H1/X autocomplete) ──

  async getRecentPrescribers() {
    if (isNative()) {
      return db.query(
        `SELECT DISTINCT prescriber_name, prescriber_address, prescriber_reg_no
         FROM sales
         WHERE prescriber_name IS NOT NULL AND prescriber_name != '' AND is_deleted = 0
         ORDER BY created_at DESC
         LIMIT 10`
      );
    }
    // Browser fallback: scan localStorage sales
    const all = lsGet(LS_SALES) || [];
    const seen = new Set();
    const result = [];
    for (const s of [...all].reverse()) {
      if (!s.prescriber_name || seen.has(s.prescriber_name)) continue;
      seen.add(s.prescriber_name);
      result.push({
        prescriber_name: s.prescriber_name,
        prescriber_address: s.prescriber_address || '',
        prescriber_reg_no: s.prescriber_reg_no || '',
      });
      if (result.length >= 10) break;
    }
    return result;
  },
};
