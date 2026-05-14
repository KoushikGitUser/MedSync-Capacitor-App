import { db } from './db';

function isNative() { return db.isReady(); }

const LS_PURCHASES = 'medsync:purchases';
const LS_PURCHASE_ITEMS = 'medsync:purchase_items';
const LS_STOCK_LOGS = 'medsync:stock_logs';
const LS_BATCHES = 'medsync:medicine_batches';
const LS_SUPPLIERS = 'medsync:suppliers';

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

function matchesSearch(purchase, supplierMap, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  const supplierName = supplierMap[purchase.supplier_id]?.name || '';
  return (
    supplierName.toLowerCase().includes(q) ||
    (purchase.invoice_no && purchase.invoice_no.toLowerCase().includes(q))
  );
}

function applyFilter(purchase, filter) {
  switch (filter) {
    case 'unpaid':
      return purchase.payment_status === 'unpaid' && !purchase.is_return;
    case 'partial':
      return purchase.payment_status === 'partial' && !purchase.is_return;
    case 'paid':
      return purchase.payment_status === 'paid' && !purchase.is_return;
    case 'returns':
      return purchase.is_return === 1;
    default:
      return true;
  }
}

export const purchaseStorageAdapter = {
  // ── Search & List ──

  async searchPurchases(query, { filter = 'all', page = 1, limit = 20 } = {}) {
    if (isNative()) {
      let baseWhere = 'p.is_deleted = 0';
      const params = [];

      // Filter
      switch (filter) {
        case 'unpaid':
          baseWhere += " AND p.payment_status = 'unpaid' AND p.is_return = 0";
          break;
        case 'partial':
          baseWhere += " AND p.payment_status = 'partial' AND p.is_return = 0";
          break;
        case 'paid':
          baseWhere += " AND p.payment_status = 'paid' AND p.is_return = 0";
          break;
        case 'returns':
          baseWhere += ' AND p.is_return = 1';
          break;
      }

      // Search
      if (query && query.trim()) {
        const q = `%${query.trim()}%`;
        baseWhere += ' AND (s.name LIKE ? COLLATE NOCASE OR p.invoice_no LIKE ? COLLATE NOCASE)';
        params.push(q, q);
      }

      const countSql = `SELECT COUNT(*) as count FROM purchases p LEFT JOIN suppliers s ON p.supplier_id = s.id WHERE ${baseWhere}`;
      const countRows = await db.query(countSql, params);
      const totalCount = countRows[0]?.count || 0;

      const offset = (page - 1) * limit;
      const dataSql = `SELECT p.*, s.name as supplier_name FROM purchases p LEFT JOIN suppliers s ON p.supplier_id = s.id WHERE ${baseWhere} ORDER BY p.invoice_date DESC, p.created_at DESC LIMIT ? OFFSET ?`;
      const purchases = await db.query(dataSql, [...params, limit, offset]);

      return { purchases, totalCount };
    }

    // Browser fallback
    const all = (lsGet(LS_PURCHASES) || []).filter((p) => !p.is_deleted);
    const suppliers = lsGet(LS_SUPPLIERS) || [];
    const supplierMap = {};
    suppliers.forEach((s) => { supplierMap[s.id] = s; });

    let filtered = all.filter((p) => matchesSearch(p, supplierMap, query) && applyFilter(p, filter));
    filtered.sort((a, b) => (b.invoice_date || '').localeCompare(a.invoice_date || '') || (b.created_at || '').localeCompare(a.created_at || ''));

    const totalCount = filtered.length;
    const offset = (page - 1) * limit;
    const purchases = filtered.slice(offset, offset + limit).map((p) => ({
      ...p,
      supplier_name: supplierMap[p.supplier_id]?.name || '',
    }));

    return { purchases, totalCount };
  },

  // ── Single Purchase ──

  async getPurchaseById(id) {
    if (isNative()) {
      const rows = await db.query(
        'SELECT p.*, s.name as supplier_name, s.state as supplier_state FROM purchases p LEFT JOIN suppliers s ON p.supplier_id = s.id WHERE p.id = ?',
        [id]
      );
      return rows[0] || null;
    }
    const purchases = lsGet(LS_PURCHASES) || [];
    const purchase = purchases.find((p) => p.id === id) || null;
    if (!purchase) return null;
    const suppliers = lsGet(LS_SUPPLIERS) || [];
    const supplier = suppliers.find((s) => s.id === purchase.supplier_id);
    return { ...purchase, supplier_name: supplier?.name || '', supplier_state: supplier?.state || '' };
  },

  // ── Purchase Items ──

  async getPurchaseItems(purchaseId) {
    if (isNative()) {
      return db.query(
        'SELECT pi.*, m.name as medicine_name, m.generic_name FROM purchase_items pi LEFT JOIN medicines m ON pi.medicine_id = m.id WHERE pi.purchase_id = ? ORDER BY pi.created_at',
        [purchaseId]
      );
    }
    const items = lsGet(LS_PURCHASE_ITEMS) || [];
    const medicines = JSON.parse(localStorage.getItem('medsync:medicines') || '[]');
    const medMap = {};
    medicines.forEach((m) => { medMap[m.id] = m; });

    return items
      .filter((i) => i.purchase_id === purchaseId)
      .map((i) => ({
        ...i,
        medicine_name: medMap[i.medicine_id]?.name || '',
        generic_name: medMap[i.medicine_id]?.generic_name || '',
      }));
  },

  // ── Check existing batch ──

  async findBatch(medicineId, batchNo) {
    if (isNative()) {
      const rows = await db.query(
        'SELECT * FROM medicine_batches WHERE medicine_id = ? AND batch_no = ? AND is_deleted = 0',
        [medicineId, batchNo]
      );
      return rows[0] || null;
    }
    const batches = lsGet(LS_BATCHES) || [];
    return batches.find((b) => b.medicine_id === medicineId && b.batch_no === batchNo && !b.is_deleted) || null;
  },

  // ── Atomic Purchase Save ──

  async savePurchaseTransaction(purchase, items, batchOps) {
    if (isNative()) {
      const statements = [];

      // 1. Insert purchase record
      const pFields = [
        'id', 'supplier_id', 'invoice_no', 'invoice_date', 'total_amount',
        'discount_amount', 'bill_discount_amount', 'gst_amount', 'cgst_amount', 'sgst_amount', 'igst_amount',
        'net_amount', 'payment_status', 'payment_amount', 'payment_mode', 'notes', 'is_return',
        'is_opening_stock', 'return_reason', 'original_purchase_id', 'po_id', 'is_deleted',
        'created_by', 'created_at', 'updated_at', 'sync_status',
      ];
      statements.push({
        statement: `INSERT INTO purchases (${pFields.join(', ')}) VALUES (${pFields.map(() => '?').join(', ')})`,
        values: pFields.map((f) => purchase[f] ?? null),
      });

      // 1b. If linked to a PO, mark it received
      if (purchase.po_id) {
        statements.push({
          statement: 'UPDATE purchase_orders SET status = ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: ['received', purchase.updated_at, purchase.po_id],
        });
      }

      // 2. For each batch op: create or update batch
      for (const op of batchOps) {
        if (op.type === 'create') {
          const bFields = [
            'id', 'medicine_id', 'batch_no', 'mfg_date', 'expiry_date',
            'mrp', 'purchase_rate', 'selling_rate', 'stock_qty', 'initial_qty',
            'is_active', 'is_deleted', 'created_at', 'updated_at', 'sync_status',
          ];
          statements.push({
            statement: `INSERT INTO medicine_batches (${bFields.join(', ')}) VALUES (${bFields.map(() => '?').join(', ')})`,
            values: bFields.map((f) => op.batch[f] ?? null),
          });
        } else if (op.type === 'update') {
          statements.push({
            statement: 'UPDATE medicine_batches SET stock_qty = stock_qty + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
            values: [op.qtyAdd, op.updatedAt, op.batchId],
          });
        }
      }

      // 3. Insert purchase items
      for (const item of items) {
        const iFields = [
          'id', 'purchase_id', 'medicine_id', 'batch_id', 'batch_no',
          'expiry_date', 'mfg_date', 'qty', 'free_qty', 'mrp',
          'purchase_rate', 'discount_percent', 'gst_percent', 'cgst_amount',
          'sgst_amount', 'igst_amount', 'total_amount', 'hsn_code',
          'qty_unit', 'original_qty', 'pack_size',
          'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO purchase_items (${iFields.join(', ')}) VALUES (${iFields.map(() => '?').join(', ')})`,
          values: iFields.map((f) => item[f] ?? null),
        });
      }

      // 4. Insert stock logs
      for (const op of batchOps) {
        const sFields = [
          'id', 'medicine_id', 'batch_id', 'log_type', 'reference_type',
          'reference_id', 'qty_change', 'stock_before', 'stock_after',
          'reason', 'created_by', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO stock_logs (${sFields.join(', ')}) VALUES (${sFields.map(() => '?').join(', ')})`,
          values: sFields.map((f) => op.stockLog[f] ?? null),
        });
      }

      // 5. Update supplier outstanding (skip for opening stock — already in supplier.opening_balance)
      if (!purchase.is_opening_stock) {
        statements.push({
          statement: 'UPDATE suppliers SET outstanding_amount = outstanding_amount + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [purchase.net_amount, purchase.updated_at, purchase.supplier_id],
        });
      }

      await db.executeTransaction(statements);
      return;
    }

    // Browser fallback — sequential localStorage updates
    try {
      // Purchase record
      const purchases = lsGet(LS_PURCHASES) || [];
      purchases.push(purchase);
      lsSet(LS_PURCHASES, purchases);

      // If linked to a PO, mark it received
      if (purchase.po_id) {
        const orders = JSON.parse(localStorage.getItem('medsync:purchase_orders') || '[]');
        const idx = orders.findIndex((o) => o.id === purchase.po_id);
        if (idx !== -1) {
          orders[idx].status = 'received';
          orders[idx].updated_at = purchase.updated_at;
          localStorage.setItem('medsync:purchase_orders', JSON.stringify(orders));
        }
      }

      // Batches: create or update
      const batches = lsGet(LS_BATCHES) || [];
      for (const op of batchOps) {
        if (op.type === 'create') {
          batches.push(op.batch);
        } else if (op.type === 'update') {
          const idx = batches.findIndex((b) => b.id === op.batchId);
          if (idx !== -1) {
            batches[idx].stock_qty = (batches[idx].stock_qty || 0) + op.qtyAdd;
            batches[idx].updated_at = op.updatedAt;
          }
        }
      }
      lsSet(LS_BATCHES, batches);

      // Purchase items
      const existingItems = lsGet(LS_PURCHASE_ITEMS) || [];
      existingItems.push(...items);
      lsSet(LS_PURCHASE_ITEMS, existingItems);

      // Stock logs
      const existingLogs = lsGet(LS_STOCK_LOGS) || [];
      existingLogs.push(...batchOps.map((op) => op.stockLog));
      lsSet(LS_STOCK_LOGS, existingLogs);

      // Supplier outstanding (skip for opening stock)
      if (!purchase.is_opening_stock) {
        const suppliers = lsGet(LS_SUPPLIERS) || [];
        const sIdx = suppliers.findIndex((s) => s.id === purchase.supplier_id);
        if (sIdx !== -1) {
          suppliers[sIdx].outstanding_amount = (suppliers[sIdx].outstanding_amount || 0) + purchase.net_amount;
          suppliers[sIdx].updated_at = purchase.updated_at;
          lsSet(LS_SUPPLIERS, suppliers);
        }
      }
    } catch (err) {
      console.error('[purchaseStorageAdapter] Browser save failed:', err);
      throw err;
    }
  },

  // ── Purchase Return (Debit Note) ──

  async savePurchaseReturn(returnPurchase, returnItems, returnBatchOps) {
    if (isNative()) {
      const statements = [];

      // 1. Insert return purchase record
      const pFields = [
        'id', 'supplier_id', 'invoice_no', 'invoice_date', 'total_amount',
        'discount_amount', 'gst_amount', 'cgst_amount', 'sgst_amount', 'igst_amount',
        'net_amount', 'payment_status', 'payment_amount', 'notes', 'is_return',
        'return_reason', 'original_purchase_id', 'is_deleted', 'created_by',
        'created_at', 'updated_at', 'sync_status',
      ];
      statements.push({
        statement: `INSERT INTO purchases (${pFields.join(', ')}) VALUES (${pFields.map(() => '?').join(', ')})`,
        values: pFields.map((f) => returnPurchase[f] ?? null),
      });

      // 2. Return items
      for (const item of returnItems) {
        const iFields = [
          'id', 'purchase_id', 'medicine_id', 'batch_id', 'batch_no',
          'expiry_date', 'mfg_date', 'qty', 'free_qty', 'mrp',
          'purchase_rate', 'discount_percent', 'gst_percent', 'cgst_amount',
          'sgst_amount', 'igst_amount', 'total_amount', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO purchase_items (${iFields.join(', ')}) VALUES (${iFields.map(() => '?').join(', ')})`,
          values: iFields.map((f) => item[f] ?? null),
        });
      }

      // 3. Decrement batch stock + stock logs
      for (const op of returnBatchOps) {
        statements.push({
          statement: 'UPDATE medicine_batches SET stock_qty = stock_qty - ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [op.qtyReduce, op.updatedAt, op.batchId],
        });

        const sFields = [
          'id', 'medicine_id', 'batch_id', 'log_type', 'reference_type',
          'reference_id', 'qty_change', 'stock_before', 'stock_after',
          'reason', 'created_by', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO stock_logs (${sFields.join(', ')}) VALUES (${sFields.map(() => '?').join(', ')})`,
          values: sFields.map((f) => op.stockLog[f] ?? null),
        });
      }

      // 4. Decrement supplier outstanding
      statements.push({
        statement: 'UPDATE suppliers SET outstanding_amount = outstanding_amount - ?, updated_at = ?, sync_status = 0 WHERE id = ?',
        values: [returnPurchase.net_amount, returnPurchase.updated_at, returnPurchase.supplier_id],
      });

      await db.executeTransaction(statements);
      return;
    }

    // Browser fallback
    try {
      const purchases = lsGet(LS_PURCHASES) || [];
      purchases.push(returnPurchase);
      lsSet(LS_PURCHASES, purchases);

      const existingItems = lsGet(LS_PURCHASE_ITEMS) || [];
      existingItems.push(...returnItems);
      lsSet(LS_PURCHASE_ITEMS, existingItems);

      const batches = lsGet(LS_BATCHES) || [];
      for (const op of returnBatchOps) {
        const idx = batches.findIndex((b) => b.id === op.batchId);
        if (idx !== -1) {
          batches[idx].stock_qty = Math.max(0, (batches[idx].stock_qty || 0) - op.qtyReduce);
          batches[idx].updated_at = op.updatedAt;
        }
      }
      lsSet(LS_BATCHES, batches);

      const existingLogs = lsGet(LS_STOCK_LOGS) || [];
      existingLogs.push(...returnBatchOps.map((op) => op.stockLog));
      lsSet(LS_STOCK_LOGS, existingLogs);

      const suppliers = lsGet(LS_SUPPLIERS) || [];
      const sIdx = suppliers.findIndex((s) => s.id === returnPurchase.supplier_id);
      if (sIdx !== -1) {
        suppliers[sIdx].outstanding_amount = Math.max(0, (suppliers[sIdx].outstanding_amount || 0) - returnPurchase.net_amount);
        suppliers[sIdx].updated_at = returnPurchase.updated_at;
        lsSet(LS_SUPPLIERS, suppliers);
      }
    } catch (err) {
      console.error('[purchaseStorageAdapter] Browser return save failed:', err);
      throw err;
    }
  },

  // ── Update Purchase (edit) ──

  async updatePurchaseTransaction(purchaseId, oldItems, oldNetAmount, purchase, newItems, newBatchOps, isOpeningStock) {
    const now = purchase.updated_at;

    if (isNative()) {
      const statements = [];

      // 1. Reverse old batch stock
      for (const oldItem of oldItems) {
        const totalOldQty = (oldItem.qty || 0) + (oldItem.free_qty || 0);
        statements.push({
          statement: 'UPDATE medicine_batches SET stock_qty = MAX(0, stock_qty - ?), updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [totalOldQty, now, oldItem.batch_id],
        });
      }

      // 2. Delete old stock logs for this purchase's items
      for (const oldItem of oldItems) {
        statements.push({
          statement: "DELETE FROM stock_logs WHERE reference_id = ? AND log_type = 'purchase'",
          values: [oldItem.id],
        });
      }

      // 3. Delete old purchase items
      statements.push({
        statement: 'DELETE FROM purchase_items WHERE purchase_id = ?',
        values: [purchaseId],
      });

      // 4. Update purchase header
      statements.push({
        statement: `UPDATE purchases SET supplier_id=?, invoice_no=?, invoice_date=?, total_amount=?,
          discount_amount=?, bill_discount_amount=?, gst_amount=?, cgst_amount=?, sgst_amount=?,
          igst_amount=?, net_amount=?, payment_status=?, payment_amount=?, payment_mode=?,
          notes=?, updated_at=?, sync_status=0 WHERE id=?`,
        values: [
          purchase.supplier_id, purchase.invoice_no, purchase.invoice_date,
          purchase.total_amount, purchase.discount_amount, purchase.bill_discount_amount,
          purchase.gst_amount, purchase.cgst_amount, purchase.sgst_amount, purchase.igst_amount,
          purchase.net_amount, purchase.payment_status, purchase.payment_amount,
          purchase.payment_mode, purchase.notes, now, purchaseId,
        ],
      });

      // 5. New batch ops
      for (const op of newBatchOps) {
        if (op.type === 'create') {
          const bFields = [
            'id', 'medicine_id', 'batch_no', 'mfg_date', 'expiry_date',
            'mrp', 'purchase_rate', 'selling_rate', 'stock_qty', 'initial_qty',
            'is_active', 'is_deleted', 'created_at', 'updated_at', 'sync_status',
          ];
          statements.push({
            statement: `INSERT INTO medicine_batches (${bFields.join(', ')}) VALUES (${bFields.map(() => '?').join(', ')})`,
            values: bFields.map((f) => op.batch[f] ?? null),
          });
        } else if (op.type === 'update') {
          statements.push({
            statement: 'UPDATE medicine_batches SET stock_qty = stock_qty + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
            values: [op.qtyAdd, op.updatedAt, op.batchId],
          });
        }
      }

      // 6. Insert new purchase items
      for (const item of newItems) {
        const iFields = [
          'id', 'purchase_id', 'medicine_id', 'batch_id', 'batch_no',
          'expiry_date', 'mfg_date', 'qty', 'free_qty', 'mrp',
          'purchase_rate', 'discount_percent', 'gst_percent', 'cgst_amount',
          'sgst_amount', 'igst_amount', 'total_amount', 'hsn_code',
          'qty_unit', 'original_qty', 'pack_size', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO purchase_items (${iFields.join(', ')}) VALUES (${iFields.map(() => '?').join(', ')})`,
          values: iFields.map((f) => item[f] ?? null),
        });
      }

      // 7. Insert new stock logs
      for (const op of newBatchOps) {
        const sFields = [
          'id', 'medicine_id', 'batch_id', 'log_type', 'reference_type',
          'reference_id', 'qty_change', 'stock_before', 'stock_after',
          'reason', 'created_by', 'created_at', 'sync_status',
        ];
        statements.push({
          statement: `INSERT INTO stock_logs (${sFields.join(', ')}) VALUES (${sFields.map(() => '?').join(', ')})`,
          values: sFields.map((f) => op.stockLog[f] ?? null),
        });
      }

      // 8. Adjust supplier outstanding by diff (skip for opening stock)
      if (!isOpeningStock) {
        const outstandingDiff = purchase.net_amount - oldNetAmount;
        statements.push({
          statement: 'UPDATE suppliers SET outstanding_amount = outstanding_amount + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
          values: [outstandingDiff, now, purchase.supplier_id],
        });
      }

      await db.executeTransaction(statements);
      return;
    }

    // Browser fallback
    try {
      const batches = lsGet(LS_BATCHES) || [];

      // Reverse old batch stock
      for (const oldItem of oldItems) {
        const totalOldQty = (oldItem.qty || 0) + (oldItem.free_qty || 0);
        const bIdx = batches.findIndex((b) => b.id === oldItem.batch_id);
        if (bIdx !== -1) {
          batches[bIdx].stock_qty = Math.max(0, (batches[bIdx].stock_qty || 0) - totalOldQty);
          batches[bIdx].updated_at = now;
        }
      }

      // Delete old purchase items + stock logs
      const oldItemIds = new Set(oldItems.map((i) => i.id));
      const allItems = lsGet(LS_PURCHASE_ITEMS) || [];
      const filteredItems = allItems.filter((i) => i.purchase_id !== purchaseId);
      const allLogs = lsGet(LS_STOCK_LOGS) || [];
      const filteredLogs = allLogs.filter((l) => !(oldItemIds.has(l.reference_id) && l.log_type === 'purchase'));

      // Update purchase header
      const purchases = lsGet(LS_PURCHASES) || [];
      const pIdx = purchases.findIndex((p) => p.id === purchaseId);
      if (pIdx !== -1) purchases[pIdx] = { ...purchases[pIdx], ...purchase };
      lsSet(LS_PURCHASES, purchases);

      // New batch ops
      for (const op of newBatchOps) {
        if (op.type === 'create') {
          batches.push(op.batch);
        } else if (op.type === 'update') {
          const idx = batches.findIndex((b) => b.id === op.batchId);
          if (idx !== -1) {
            batches[idx].stock_qty = (batches[idx].stock_qty || 0) + op.qtyAdd;
            batches[idx].updated_at = op.updatedAt;
          }
        }
      }
      lsSet(LS_BATCHES, batches);

      filteredItems.push(...newItems);
      lsSet(LS_PURCHASE_ITEMS, filteredItems);

      filteredLogs.push(...newBatchOps.map((op) => op.stockLog));
      lsSet(LS_STOCK_LOGS, filteredLogs);

      // Adjust supplier outstanding
      if (!isOpeningStock) {
        const suppliers = lsGet(LS_SUPPLIERS) || [];
        const sIdx = suppliers.findIndex((s) => s.id === purchase.supplier_id);
        if (sIdx !== -1) {
          const outstandingDiff = purchase.net_amount - oldNetAmount;
          suppliers[sIdx].outstanding_amount = (suppliers[sIdx].outstanding_amount || 0) + outstandingDiff;
          suppliers[sIdx].updated_at = now;
          lsSet(LS_SUPPLIERS, suppliers);
        }
      }
    } catch (err) {
      console.error('[purchaseStorageAdapter] Browser update failed:', err);
      throw err;
    }
  },

  // ── Delete ──

  async deletePurchase(id) {
    if (isNative()) {
      const now = new Date().toISOString();
      await db.run('UPDATE purchases SET is_deleted = 1, updated_at = ? WHERE id = ?', [now, id]);
      return;
    }
    const purchases = lsGet(LS_PURCHASES) || [];
    const idx = purchases.findIndex((p) => p.id === id);
    if (idx !== -1) {
      purchases[idx].is_deleted = 1;
      purchases[idx].updated_at = new Date().toISOString();
      lsSet(LS_PURCHASES, purchases);
    }
  },

  // ── Stock Logs ──

  async getStockLogsByBatch(batchId) {
    if (isNative()) {
      return db.query(
        'SELECT * FROM stock_logs WHERE batch_id = ? ORDER BY created_at DESC',
        [batchId]
      );
    }
    const logs = lsGet(LS_STOCK_LOGS) || [];
    return logs.filter((l) => l.batch_id === batchId).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
  },
};
