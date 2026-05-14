import { purchaseStorageAdapter } from './purchase-storage-adapter';
import { medicineStorageAdapter } from './medicine-storage-adapter';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';
import { nowISO } from '@/utils/date';
import { calculateLineItem } from '@/utils/gst-calculator';
import { PURCHASE_PAGE_SIZE } from '@/constants/purchase-options';

const purchaseService = {
  async searchPurchases(query = '', { filter = 'all', page = 1 } = {}) {
    const { purchases, totalCount } = await purchaseStorageAdapter.searchPurchases(query, {
      filter,
      page,
      limit: PURCHASE_PAGE_SIZE,
    });
    const totalPages = Math.max(1, Math.ceil(totalCount / PURCHASE_PAGE_SIZE));
    return { purchases, totalCount, totalPages };
  },

  async getPurchaseDetail(id) {
    const purchase = await purchaseStorageAdapter.getPurchaseById(id);
    if (!purchase) return null;
    const items = await purchaseStorageAdapter.getPurchaseItems(id);
    return { purchase, items };
  },

  async checkBatchExists(medicineId, batchNo) {
    return purchaseStorageAdapter.findBatch(medicineId, batchNo);
  },

  async createPurchase(headerData, lineItems, pharmacyState) {
    const now = nowISO();
    const purchaseId = generateUUID();
    const supplierState = headerData.supplierState || null;

    // Calculate each line item's GST and build records
    const processedItems = [];
    const batchOps = [];
    let totalAmount = 0;
    let totalDiscountAmount = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;

    for (const line of lineItems) {
      const totalQty = (line.qty || 0) + (line.freeQty || 0);
      const calc = calculateLineItem(
        line.purchaseRate,
        line.qty,
        line.discountPercent || 0,
        line.gstPercent || 0,
        pharmacyState,
        supplierState
      );

      totalAmount += calc.gross;
      totalDiscountAmount += calc.discountAmount;
      totalCgst += calc.cgst;
      totalSgst += calc.sgst;
      totalIgst += calc.igst;

      // Check if batch exists
      const existingBatch = await purchaseStorageAdapter.findBatch(line.medicineId, line.batchNo);
      let batchId;
      let stockBefore = 0;

      if (existingBatch) {
        batchId = existingBatch.id;
        stockBefore = existingBatch.stock_qty || 0;

        batchOps.push({
          type: 'update',
          batchId: existingBatch.id,
          qtyAdd: totalQty,
          updatedAt: now,
          stockLog: {
            id: generateUUID(),
            medicine_id: line.medicineId,
            batch_id: existingBatch.id,
            log_type: 'purchase',
            reference_type: 'purchase_item',
            reference_id: null, // will be set below
            qty_change: totalQty,
            stock_before: stockBefore,
            stock_after: stockBefore + totalQty,
            reason: null,
            created_by: headerData.createdBy || null,
            created_at: now,
            sync_status: 0,
          },
        });
      } else {
        batchId = generateUUID();
        batchOps.push({
          type: 'create',
          batch: {
            id: batchId,
            medicine_id: line.medicineId,
            batch_no: line.batchNo.trim(),
            mfg_date: line.mfgDate || null,
            expiry_date: line.expiryDate,
            mrp: line.mrp,
            // Spread the invoice cost across all received units (paid + free)
            // so profit reports reflect actual cost per piece.
            // e.g. 35 paid + 5 free → effective rate = (35 × rate) / 40
            purchase_rate: totalQty > 0
              ? Math.round((line.qty * line.purchaseRate) / totalQty)
              : line.purchaseRate,
            // Prefer the selling rate from the invoice (already per-piece paise, ex-GST).
            // Fall back to deriving from MRP when the invoice had no S.Rate column.
            selling_rate: line.sellingRate > 0
              ? line.sellingRate
              : (line.gstPercent > 0
                ? Math.round(line.mrp / (1 + line.gstPercent / 100))
                : line.mrp),
            stock_qty: totalQty,
            initial_qty: totalQty,
            is_active: 1,
            is_deleted: 0,
            created_at: now,
            updated_at: now,
            sync_status: 0,
          },
          stockLog: {
            id: generateUUID(),
            medicine_id: line.medicineId,
            batch_id: batchId,
            log_type: 'purchase',
            reference_type: 'purchase_item',
            reference_id: null,
            qty_change: totalQty,
            stock_before: 0,
            stock_after: totalQty,
            reason: null,
            created_by: headerData.createdBy || null,
            created_at: now,
            sync_status: 0,
          },
        });
      }

      const itemId = generateUUID();
      processedItems.push({
        id: itemId,
        purchase_id: purchaseId,
        medicine_id: line.medicineId,
        batch_id: batchId,
        batch_no: line.batchNo.trim(),
        expiry_date: line.expiryDate,
        mfg_date: line.mfgDate || null,
        qty: line.qty,
        free_qty: line.freeQty || 0,
        mrp: line.mrp,
        purchase_rate: line.purchaseRate,
        discount_percent: line.discountPercent || 0,
        gst_percent: line.gstPercent || 0,
        cgst_amount: calc.cgst,
        sgst_amount: calc.sgst,
        igst_amount: calc.igst,
        total_amount: calc.totalAmount,
        hsn_code: line.hsnCode || null,
        qty_unit: line.qtyUnit || 'piece',
        original_qty: line.originalQty || line.qty,
        pack_size: line.packSize || 1,
        created_at: now,
        sync_status: 0,
      });

      // Set reference_id on the stock log now that we have the item ID
      const lastOp = batchOps[batchOps.length - 1];
      lastOp.stockLog.reference_id = itemId;
    }

    const gstAmount = totalCgst + totalSgst + totalIgst;
    // bill-level discount (already calculated in the hook and passed via headerData)
    const billDiscountAmount = headerData.billDiscountAmount || 0;
    const netAmount = totalAmount - totalDiscountAmount + gstAmount - billDiscountAmount;
    // Opening stock entries are treated as fully paid (historical stock, not new payable)
    const isOpeningStock = headerData.isOpeningStock ? 1 : 0;
    const paymentAmount = isOpeningStock ? netAmount : (headerData.paymentAmount || 0);
    let paymentStatus = 'unpaid';
    if (isOpeningStock || (paymentAmount >= netAmount && netAmount > 0)) paymentStatus = 'paid';
    else if (paymentAmount > 0) paymentStatus = 'partial';

    const purchase = {
      id: purchaseId,
      supplier_id: headerData.supplierId,
      invoice_no: headerData.invoiceNo.trim(),
      invoice_date: headerData.invoiceDate,
      total_amount: totalAmount,
      discount_amount: totalDiscountAmount,
      bill_discount_amount: billDiscountAmount,
      gst_amount: gstAmount,
      cgst_amount: totalCgst,
      sgst_amount: totalSgst,
      igst_amount: totalIgst,
      net_amount: netAmount,
      payment_status: paymentStatus,
      payment_amount: paymentAmount,
      payment_mode: headerData.paymentMode || 'cash',
      notes: headerData.notes?.trim() || null,
      is_return: 0,
      is_opening_stock: isOpeningStock,
      return_reason: null,
      original_purchase_id: null,
      po_id: headerData.poId || null,
      is_deleted: 0,
      created_by: headerData.createdBy || null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    await purchaseStorageAdapter.savePurchaseTransaction(purchase, processedItems, batchOps);

    // Lazy-push parent medicines + new batches so server-side FKs resolve.
    try {
      const seenMed = new Set();
      for (const item of processedItems) {
        if (item.medicine_id && !seenMed.has(item.medicine_id)) {
          seenMed.add(item.medicine_id);
          const med = await medicineStorageAdapter.getMedicineById(item.medicine_id);
          if (med && med.sync_status === 0) {
            syncService.enqueue('medicines', med.id, 'insert', med).catch(() => {});
          }
        }
      }
      for (const op of batchOps) {
        if (op.type === 'create' && op.batch) {
          syncService.enqueue('medicine_batches', op.batch.id, 'insert', op.batch).catch(() => {});
        } else if (op.type === 'update' && op.batchId) {
          const b = await medicineStorageAdapter.getBatchById(op.batchId);
          if (b && b.sync_status === 0) {
            syncService.enqueue('medicine_batches', b.id, 'update', b).catch(() => {});
          }
        }
      }
    } catch { /* best-effort */ }

    // Enqueue for sync (best effort — does not fail the purchase if this throws)
    syncService.enqueue('purchases', purchase.id, 'insert', purchase).catch(() => {});
    for (const item of processedItems) {
      syncService.enqueue('purchase_items', item.id, 'insert', item).catch(() => {});
    }

    return { purchase, items: processedItems };
  },

  async updatePurchase(id, headerData, lineItems, pharmacyState) {
    const now = nowISO();
    const supplierState = headerData.supplierState || null;

    const [oldItems, oldPurchase] = await Promise.all([
      purchaseStorageAdapter.getPurchaseItems(id),
      purchaseStorageAdapter.getPurchaseById(id),
    ]);
    if (!oldPurchase) throw new Error('Purchase not found');

    const processedItems = [];
    const batchOps = [];
    let totalAmount = 0;
    let totalDiscountAmount = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;

    for (const line of lineItems) {
      const totalQty = (line.qty || 0) + (line.freeQty || 0);
      const calc = calculateLineItem(
        line.purchaseRate,
        line.qty,
        line.discountPercent || 0,
        line.gstPercent || 0,
        pharmacyState,
        supplierState
      );

      totalAmount += calc.gross;
      totalDiscountAmount += calc.discountAmount;
      totalCgst += calc.cgst;
      totalSgst += calc.sgst;
      totalIgst += calc.igst;

      const existingBatch = await purchaseStorageAdapter.findBatch(line.medicineId, line.batchNo);
      let batchId;
      let stockBefore = 0;

      if (existingBatch) {
        batchId = existingBatch.id;
        // Stock before = current stock minus what the old purchase had added for this batch
        const oldItemForBatch = oldItems.find((oi) => oi.batch_id === existingBatch.id);
        const oldBatchQty = oldItemForBatch
          ? (oldItemForBatch.qty || 0) + (oldItemForBatch.free_qty || 0)
          : 0;
        stockBefore = Math.max(0, (existingBatch.stock_qty || 0) - oldBatchQty);

        batchOps.push({
          type: 'update',
          batchId: existingBatch.id,
          qtyAdd: totalQty,
          updatedAt: now,
          stockLog: {
            id: generateUUID(),
            medicine_id: line.medicineId,
            batch_id: existingBatch.id,
            log_type: 'purchase',
            reference_type: 'purchase_item',
            reference_id: null,
            qty_change: totalQty,
            stock_before: stockBefore,
            stock_after: stockBefore + totalQty,
            reason: null,
            created_by: headerData.createdBy || null,
            created_at: now,
            sync_status: 0,
          },
        });
      } else {
        batchId = generateUUID();
        batchOps.push({
          type: 'create',
          batch: {
            id: batchId,
            medicine_id: line.medicineId,
            batch_no: line.batchNo.trim(),
            mfg_date: line.mfgDate || null,
            expiry_date: line.expiryDate,
            mrp: line.mrp,
            purchase_rate: totalQty > 0
              ? Math.round((line.qty * line.purchaseRate) / totalQty)
              : line.purchaseRate,
            selling_rate: line.sellingRate > 0
              ? line.sellingRate
              : (line.gstPercent > 0
                ? Math.round(line.mrp / (1 + line.gstPercent / 100))
                : line.mrp),
            stock_qty: totalQty,
            initial_qty: totalQty,
            is_active: 1,
            is_deleted: 0,
            created_at: now,
            updated_at: now,
            sync_status: 0,
          },
          stockLog: {
            id: generateUUID(),
            medicine_id: line.medicineId,
            batch_id: batchId,
            log_type: 'purchase',
            reference_type: 'purchase_item',
            reference_id: null,
            qty_change: totalQty,
            stock_before: 0,
            stock_after: totalQty,
            reason: null,
            created_by: headerData.createdBy || null,
            created_at: now,
            sync_status: 0,
          },
        });
      }

      const itemId = generateUUID();
      processedItems.push({
        id: itemId,
        purchase_id: id,
        medicine_id: line.medicineId,
        batch_id: batchId,
        batch_no: line.batchNo.trim(),
        expiry_date: line.expiryDate,
        mfg_date: line.mfgDate || null,
        qty: line.qty,
        free_qty: line.freeQty || 0,
        mrp: line.mrp,
        purchase_rate: line.purchaseRate,
        discount_percent: line.discountPercent || 0,
        gst_percent: line.gstPercent || 0,
        cgst_amount: calc.cgst,
        sgst_amount: calc.sgst,
        igst_amount: calc.igst,
        total_amount: calc.totalAmount,
        hsn_code: line.hsnCode || null,
        qty_unit: line.qtyUnit || 'piece',
        original_qty: line.originalQty || line.qty,
        pack_size: line.packSize || 1,
        created_at: now,
        sync_status: 0,
      });

      const lastOp = batchOps[batchOps.length - 1];
      lastOp.stockLog.reference_id = itemId;
    }

    const gstAmount = totalCgst + totalSgst + totalIgst;
    const billDiscountAmount = headerData.billDiscountAmount || 0;
    const netAmount = totalAmount - totalDiscountAmount + gstAmount - billDiscountAmount;
    const isOpeningStock = oldPurchase.is_opening_stock ? 1 : 0;
    const paymentAmount = isOpeningStock ? netAmount : (headerData.paymentAmount || 0);
    let paymentStatus = 'unpaid';
    if (isOpeningStock || (paymentAmount >= netAmount && netAmount > 0)) paymentStatus = 'paid';
    else if (paymentAmount > 0) paymentStatus = 'partial';

    const updatedPurchase = {
      id,
      supplier_id: headerData.supplierId,
      invoice_no: headerData.invoiceNo.trim(),
      invoice_date: headerData.invoiceDate,
      total_amount: totalAmount,
      discount_amount: totalDiscountAmount,
      bill_discount_amount: billDiscountAmount,
      gst_amount: gstAmount,
      cgst_amount: totalCgst,
      sgst_amount: totalSgst,
      igst_amount: totalIgst,
      net_amount: netAmount,
      payment_status: paymentStatus,
      payment_amount: paymentAmount,
      payment_mode: headerData.paymentMode || 'cash',
      notes: headerData.notes?.trim() || null,
      updated_at: now,
      sync_status: 0,
    };

    await purchaseStorageAdapter.updatePurchaseTransaction(
      id, oldItems, oldPurchase.net_amount, updatedPurchase, processedItems, batchOps, isOpeningStock
    );

    // Enqueue for sync (best effort)
    syncService.enqueue('purchases', updatedPurchase.id, 'update', updatedPurchase).catch(() => {});
    for (const item of processedItems) {
      syncService.enqueue('purchase_items', item.id, 'insert', item).catch(() => {});
    }

    return { purchase: updatedPurchase, items: processedItems };
  },

  async createPurchaseReturn(originalPurchaseId, returnLineItems, reason, headerData) {
    const now = nowISO();
    const returnId = generateUUID();

    const originalPurchase = await purchaseStorageAdapter.getPurchaseById(originalPurchaseId);
    if (!originalPurchase) throw new Error('Original purchase not found');

    const returnItems = [];
    const returnBatchOps = [];
    let totalAmount = 0;
    let totalDiscountAmount = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;

    for (const line of returnLineItems) {
      const itemId = generateUUID();
      // Accumulate gross (before discount/GST) matching createPurchase convention.
      const gross = (line.purchase_rate || 0) * (line.return_qty || 0);
      const discountAmt = Math.round(gross * (line.discount_percent || 0) / 100);
      totalAmount += gross;
      totalDiscountAmount += discountAmt;
      totalCgst += line.cgst_amount || 0;
      totalSgst += line.sgst_amount || 0;
      totalIgst += line.igst_amount || 0;

      returnItems.push({
        id: itemId,
        purchase_id: returnId,
        medicine_id: line.medicine_id,
        batch_id: line.batch_id,
        batch_no: line.batch_no,
        expiry_date: line.expiry_date,
        mfg_date: line.mfg_date || null,
        qty: line.return_qty,
        free_qty: 0,
        mrp: line.mrp,
        purchase_rate: line.purchase_rate,
        discount_percent: line.discount_percent || 0,
        gst_percent: line.gst_percent || 0,
        cgst_amount: line.cgst_amount || 0,
        sgst_amount: line.sgst_amount || 0,
        igst_amount: line.igst_amount || 0,
        total_amount: line.total_amount || 0,
        created_at: now,
        sync_status: 0,
      });

      returnBatchOps.push({
        batchId: line.batch_id,
        qtyReduce: line.return_qty,
        updatedAt: now,
        stockLog: {
          id: generateUUID(),
          medicine_id: line.medicine_id,
          batch_id: line.batch_id,
          log_type: 'return_out',
          reference_type: 'purchase_item',
          reference_id: itemId,
          qty_change: -line.return_qty,
          stock_before: line.current_stock || 0,
          stock_after: Math.max(0, (line.current_stock || 0) - line.return_qty),
          reason: reason,
          created_by: headerData?.createdBy || null,
          created_at: now,
          sync_status: 0,
        },
      });
    }

    const gstAmount = totalCgst + totalSgst + totalIgst;
    const netAmount = totalAmount - totalDiscountAmount + gstAmount;

    const returnPurchase = {
      id: returnId,
      supplier_id: originalPurchase.supplier_id,
      invoice_no: `RET-${originalPurchase.invoice_no}`,
      invoice_date: now.split('T')[0],
      total_amount: totalAmount,
      discount_amount: totalDiscountAmount,
      gst_amount: gstAmount,
      cgst_amount: totalCgst,
      sgst_amount: totalSgst,
      igst_amount: totalIgst,
      net_amount: netAmount,
      payment_status: 'paid',
      payment_amount: netAmount,
      notes: reason,
      is_return: 1,
      return_reason: reason,
      original_purchase_id: originalPurchaseId,
      is_deleted: 0,
      created_by: headerData?.createdBy || null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    await purchaseStorageAdapter.savePurchaseReturn(returnPurchase, returnItems, returnBatchOps);

    // Enqueue for sync (best effort)
    syncService.enqueue('purchases', returnPurchase.id, 'insert', returnPurchase).catch(() => {});
    for (const item of returnItems) {
      syncService.enqueue('purchase_items', item.id, 'insert', item).catch(() => {});
    }

    return { purchase: returnPurchase, items: returnItems };
  },

  async deletePurchase(id) {
    await purchaseStorageAdapter.deletePurchase(id);
    syncService.enqueue('purchases', id, 'delete', { id }).catch(() => {});
  },
};

export default purchaseService;
