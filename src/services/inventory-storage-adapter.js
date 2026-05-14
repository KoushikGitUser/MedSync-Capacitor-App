import { db } from './db';

function isNative() { return db.isReady(); }

const LS_BATCHES = 'medsync:medicine_batches';
const LS_MEDICINES = 'medsync:medicines';
const LS_STOCK_LOGS = 'medsync:stock_logs';
const LS_PURCHASE_ORDERS = 'medsync:purchase_orders';
const LS_PO_ITEMS = 'medsync:purchase_order_items';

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

export const inventoryStorageAdapter = {
  // ── Stock Summary ──

  async getStockSummary() {
    if (isNative()) {
      const rows = await db.query(
        `SELECT
          COUNT(DISTINCT m.id) as total_medicines,
          COALESCE(SUM(mb.stock_qty * mb.purchase_rate), 0) as stock_value_cost,
          COALESCE(SUM(mb.stock_qty * mb.mrp), 0) as stock_value_mrp
        FROM medicines m
        LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id AND mb.is_deleted = 0 AND mb.is_active = 1 AND mb.stock_qty > 0
        WHERE m.is_active = 1 AND m.is_deleted = 0`
      );
      return rows[0] || { total_medicines: 0, stock_value_cost: 0, stock_value_mrp: 0 };
    }

    // Browser fallback
    const medicines = (lsGet(LS_MEDICINES) || []).filter((m) => m.is_active && !m.is_deleted);
    const batches = (lsGet(LS_BATCHES) || []).filter((b) => !b.is_deleted && b.is_active && b.stock_qty > 0);

    let stockValueCost = 0;
    let stockValueMrp = 0;
    for (const b of batches) {
      stockValueCost += (b.stock_qty || 0) * (b.purchase_rate || 0);
      stockValueMrp += (b.stock_qty || 0) * (b.mrp || 0);
    }

    return {
      total_medicines: medicines.length,
      stock_value_cost: stockValueCost,
      stock_value_mrp: stockValueMrp,
    };
  },

  // ── Stock Adjustment (atomic) ──

  async saveAdjustmentTransaction(batchId, newStockQty, stockLog) {
    if (isNative()) {
      const statements = [
        {
          statement: 'UPDATE medicine_batches SET stock_qty = ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [newStockQty, stockLog.created_at, batchId],
        },
        {
          statement: `INSERT INTO stock_logs (id, medicine_id, batch_id, log_type, reference_type, reference_id, qty_change, stock_before, stock_after, reason, created_by, created_at, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          values: [
            stockLog.id, stockLog.medicine_id, stockLog.batch_id,
            stockLog.log_type, stockLog.reference_type, stockLog.reference_id,
            stockLog.qty_change, stockLog.stock_before, stockLog.stock_after,
            stockLog.reason, stockLog.created_by, stockLog.created_at,
            stockLog.sync_status,
          ],
        },
      ];
      await db.executeTransaction(statements);
      return;
    }

    // Browser fallback
    const batches = lsGet(LS_BATCHES) || [];
    const idx = batches.findIndex((b) => b.id === batchId);
    if (idx !== -1) {
      batches[idx].stock_qty = newStockQty;
      batches[idx].updated_at = stockLog.created_at;
      lsSet(LS_BATCHES, batches);
    }

    const logs = lsGet(LS_STOCK_LOGS) || [];
    logs.push(stockLog);
    lsSet(LS_STOCK_LOGS, logs);
  },

  // ── Low Stock Medicines ──

  async getLowStockMedicines() {
    if (isNative()) {
      const rows = await db.query(
        `SELECT
          m.id as medicine_id,
          m.name,
          m.manufacturer,
          COALESCE(SUM(mb.stock_qty), 0) as current_stock,
          COALESCE(sas.min_stock_qty, 10) as min_stock_qty,
          COALESCE(sas.auto_order_qty, 0) as auto_order_qty,
          (SELECT mb2.purchase_rate FROM medicine_batches mb2
           WHERE mb2.medicine_id = m.id AND mb2.is_deleted = 0
           ORDER BY mb2.created_at DESC LIMIT 1) as last_purchase_rate
        FROM medicines m
        LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id AND mb.is_deleted = 0 AND mb.is_active = 1
        LEFT JOIN stock_alert_settings sas ON sas.medicine_id = m.id
        WHERE m.is_active = 1 AND m.is_deleted = 0
        GROUP BY m.id
        HAVING current_stock <= COALESCE(sas.min_stock_qty, 10) AND current_stock >= 0
        ORDER BY current_stock ASC`
      );
      return rows;
    }

    // Browser fallback
    const medicines = (lsGet(LS_MEDICINES) || []).filter((m) => m.is_active && !m.is_deleted);
    const allBatches = lsGet(LS_BATCHES) || [];

    const result = [];
    for (const m of medicines) {
      const medBatches = allBatches.filter(
        (b) => b.medicine_id === m.id && b.is_active && !b.is_deleted
      );
      const currentStock = medBatches.reduce((sum, b) => sum + (b.stock_qty || 0), 0);
      const minStockQty = 10; // default in browser

      if (currentStock <= minStockQty) {
        const sorted = [...medBatches].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
        result.push({
          medicine_id: m.id,
          name: m.name,
          manufacturer: m.manufacturer,
          current_stock: currentStock,
          min_stock_qty: minStockQty,
          auto_order_qty: 0,
          last_purchase_rate: sorted[0]?.purchase_rate || 0,
        });
      }
    }

    result.sort((a, b) => a.current_stock - b.current_stock);
    return result;
  },

  // ── Purchase Order Save (atomic) ──

  async savePurchaseOrder(po, poItems) {
    if (isNative()) {
      const statements = [];

      // 1. Insert purchase order
      const poFields = [
        'id', 'supplier_id', 'po_number', 'po_date', 'status',
        'total_amount', 'notes', 'is_deleted', 'created_by',
        'created_at', 'updated_at', 'sync_status',
      ];
      statements.push({
        statement: `INSERT INTO purchase_orders (${poFields.join(', ')}) VALUES (${poFields.map(() => '?').join(', ')})`,
        values: poFields.map((f) => po[f] ?? null),
      });

      // 2. Insert PO items
      for (const item of poItems) {
        const itemFields = [
          'id', 'po_id', 'medicine_id', 'required_qty', 'current_stock',
          'estimated_rate', 'notes', 'created_at',
        ];
        statements.push({
          statement: `INSERT INTO purchase_order_items (${itemFields.join(', ')}) VALUES (${itemFields.map(() => '?').join(', ')})`,
          values: itemFields.map((f) => item[f] ?? null),
        });
      }

      await db.executeTransaction(statements);
      return;
    }

    // Browser fallback
    const orders = lsGet(LS_PURCHASE_ORDERS) || [];
    orders.push(po);
    lsSet(LS_PURCHASE_ORDERS, orders);

    const existingItems = lsGet(LS_PO_ITEMS) || [];
    existingItems.push(...poItems);
    lsSet(LS_PO_ITEMS, existingItems);
  },

  // ── Get pending POs (for Link-to-Order dropdown in GRN form) ──

  async getPendingPurchaseOrders() {
    if (isNative()) {
      return db.query(
        `SELECT po.*, s.name as supplier_name
         FROM purchase_orders po
         LEFT JOIN suppliers s ON po.supplier_id = s.id
         WHERE po.is_deleted = 0 AND po.status = 'pending'
         ORDER BY po.created_at DESC`
      );
    }
    const orders = lsGet(LS_PURCHASE_ORDERS) || [];
    const suppliers = JSON.parse(localStorage.getItem('medsync:suppliers') || '[]');
    const supplierMap = {};
    suppliers.forEach((s) => { supplierMap[s.id] = s; });
    return orders
      .filter((o) => !o.is_deleted && o.status === 'pending')
      .map((o) => ({ ...o, supplier_name: supplierMap[o.supplier_id]?.name || '' }))
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  },

  // ── Get all POs (for Orders tab — all statuses) ──

  async getAllPurchaseOrders() {
    if (isNative()) {
      return db.query(
        `SELECT po.*, s.name as supplier_name
         FROM purchase_orders po
         LEFT JOIN suppliers s ON po.supplier_id = s.id
         WHERE po.is_deleted = 0
         ORDER BY po.created_at DESC`
      );
    }
    const orders = lsGet(LS_PURCHASE_ORDERS) || [];
    const suppliers = JSON.parse(localStorage.getItem('medsync:suppliers') || '[]');
    const supplierMap = {};
    suppliers.forEach((s) => { supplierMap[s.id] = s; });
    return orders
      .filter((o) => !o.is_deleted)
      .map((o) => ({ ...o, supplier_name: supplierMap[o.supplier_id]?.name || '' }))
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  },

  // ── Get single PO by ID ──

  async getPurchaseOrderById(poId) {
    if (isNative()) {
      const rows = await db.query(
        `SELECT po.*, s.name as supplier_name, s.state as supplier_state
         FROM purchase_orders po
         LEFT JOIN suppliers s ON po.supplier_id = s.id
         WHERE po.id = ?`,
        [poId]
      );
      return rows[0] || null;
    }
    const orders = lsGet(LS_PURCHASE_ORDERS) || [];
    const order = orders.find((o) => o.id === poId) || null;
    if (!order) return null;
    const suppliers = JSON.parse(localStorage.getItem('medsync:suppliers') || '[]');
    const supplier = suppliers.find((s) => s.id === order.supplier_id);
    return { ...order, supplier_name: supplier?.name || '', supplier_state: supplier?.state || '' };
  },

  // ── Get items for a PO ──

  async getPurchaseOrderItems(poId) {
    if (isNative()) {
      return db.query(
        `SELECT poi.*, m.name as medicine_name
         FROM purchase_order_items poi
         LEFT JOIN medicines m ON poi.medicine_id = m.id
         WHERE poi.po_id = ?
         ORDER BY poi.created_at`,
        [poId]
      );
    }
    const items = lsGet(LS_PO_ITEMS) || [];
    const medicines = JSON.parse(localStorage.getItem('medsync:medicines') || '[]');
    const medMap = {};
    medicines.forEach((m) => { medMap[m.id] = m; });
    return items
      .filter((i) => i.po_id === poId)
      .map((i) => ({ ...i, medicine_name: medMap[i.medicine_id]?.name || '' }));
  },

  // ── Update PO status ──

  async updatePoStatus(poId, status, updatedAt) {
    if (isNative()) {
      await db.run(
        'UPDATE purchase_orders SET status = ?, updated_at = ?, sync_status = 0 WHERE id = ?',
        [status, updatedAt, poId]
      );
      return;
    }
    const orders = lsGet(LS_PURCHASE_ORDERS) || [];
    const idx = orders.findIndex((o) => o.id === poId);
    if (idx !== -1) {
      orders[idx].status = status;
      orders[idx].updated_at = updatedAt;
      lsSet(LS_PURCHASE_ORDERS, orders);
    }
  },

  // ── PO Number Generator ──

  async getNextPoNumber() {
    if (isNative()) {
      const rows = await db.query('SELECT COUNT(*) as count FROM purchase_orders');
      const count = (rows[0]?.count || 0) + 1;
      return `PO-${String(count).padStart(5, '0')}`;
    }

    const orders = lsGet(LS_PURCHASE_ORDERS) || [];
    const count = orders.length + 1;
    return `PO-${String(count).padStart(5, '0')}`;
  },
};
