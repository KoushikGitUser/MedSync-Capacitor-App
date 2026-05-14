import { salesStorageAdapter } from './sales-storage-adapter';
import { medicineStorageAdapter } from './medicine-storage-adapter';
import medicineService from './medicine.service';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';
import { nowISO } from '@/utils/date';
import { calculateLineItem } from '@/utils/gst-calculator';
import { roundToNearestRupee } from '@/utils/money';
import { sanitizeText } from '@/utils/sanitize';
import { SALES_PAGE_SIZE } from '@/constants/sales-options';
import usePharmacyStore from '@/stores/pharmacyStore';

const salesService = {
  async getDailySummary(dateString) {
    const date = dateString || new Date().toISOString().slice(0, 10);
    return salesStorageAdapter.getDailySummary(date);
  },

  async getWeeklySales() {
    return salesStorageAdapter.getWeeklySales();
  },

  async getMonthlySales(days) {
    return salesStorageAdapter.getMonthlySales(days);
  },

  async getTopMedicines(limit) {
    return salesStorageAdapter.getTopMedicines(limit);
  },

  async getProfitMTD() {
    return salesStorageAdapter.getProfitMTD();
  },

  async getMonthlySummaryMTD() {
    return salesStorageAdapter.getMonthlySummaryMTD();
  },

  async getCustomerCreditSummary() {
    return salesStorageAdapter.getCustomerCreditSummary();
  },

  async searchSales(query = '', { filter = 'all', page = 1 } = {}) {
    const { sales, totalCount } = await salesStorageAdapter.searchSales(query, {
      filter,
      page,
      limit: SALES_PAGE_SIZE,
    });
    const totalPages = Math.max(1, Math.ceil(totalCount / SALES_PAGE_SIZE));
    return { sales, totalCount, totalPages };
  },

  async getSaleDetail(id) {
    const sale = await salesStorageAdapter.getSaleById(id);
    if (!sale) return null;
    const items = await salesStorageAdapter.getSaleItems(id);
    return { sale, items };
  },

  async getFIFOBatch(medicineId) {
    return salesStorageAdapter.getFIFOBatch(medicineId);
  },

  async getRecentPrescribers() {
    return salesStorageAdapter.getRecentPrescribers();
  },

  async getAvailableBatches(medicineId) {
    return salesStorageAdapter.getAvailableBatches(medicineId);
  },

  async searchMedicinesForPOS(query) {
    if (!query || query.length < 1) return { medicines: [], synonymMatch: null };
    const result = await medicineService.searchMedicines(query, { page: 1 });
    return { medicines: result.medicines.slice(0, 10), synonymMatch: result.synonymMatch || null };
  },

  async createSale(billData, lineItems, pharmacyState) {
    const now = nowISO();
    const saleId = generateUUID();

    // Generate invoice number
    const { invoiceNo, newCounter } = await salesStorageAdapter.getNextInvoiceNumber();

    // Process each line item: calculate GST, verify stock, build records
    const processedItems = [];
    const batchOps = [];
    let subtotal = 0;
    let totalDiscountAmount = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;
    let hasScheduleH1 = 0;
    let hasScheduleX = 0;

    for (const line of lineItems) {
      // Re-verify batch stock
      const batch = await salesStorageAdapter.getBatchById(line.batchId);
      if (!batch || batch.stock_qty < line.qty) {
        throw new Error(`Insufficient stock for ${line.medicineName}. Available: ${batch?.stock_qty ?? 0}`);
      }

      const calc = calculateLineItem(
        line.sellingRate,
        line.qty,
        line.discountPercent || 0,
        line.gstPercent || 0,
        pharmacyState,
        null // walk-in customer = same state (intra-state)
      );

      subtotal += calc.gross;
      totalDiscountAmount += calc.discountAmount;
      totalCgst += calc.cgst;
      totalSgst += calc.sgst;
      totalIgst += calc.igst;

      // Check schedule type
      if (line.scheduleType === 'H1') hasScheduleH1 = 1;
      if (line.scheduleType === 'X') hasScheduleX = 1;

      const itemId = generateUUID();
      processedItems.push({
        id: itemId,
        sale_id: saleId,
        medicine_id: line.medicineId,
        batch_id: line.batchId,
        medicine_name: line.medicineName,
        batch_no: line.batchNo,
        expiry_date: line.expiryDate,
        hsn_code: line.hsnCode || null,
        schedule_type: line.scheduleType || 'NONE',
        qty: line.qty,
        mrp: line.mrp,
        selling_rate: line.sellingRate,
        discount_percent: line.discountPercent || 0,
        discount_amount: calc.discountAmount,
        gst_percent: line.gstPercent || 0,
        cgst_amount: calc.cgst,
        sgst_amount: calc.sgst,
        igst_amount: calc.igst,
        total_amount: calc.totalAmount,
        created_at: now,
        sync_status: 0,
      });

      const stockBefore = batch.stock_qty;
      batchOps.push({
        batchId: line.batchId,
        qtyReduce: line.qty,
        updatedAt: now,
        stockLog: {
          id: generateUUID(),
          medicine_id: line.medicineId,
          batch_id: line.batchId,
          log_type: 'sale',
          reference_type: 'sale_item',
          reference_id: itemId,
          qty_change: -line.qty,
          stock_before: stockBefore,
          stock_after: stockBefore - line.qty,
          reason: null,
          created_by: billData.createdBy || null,
          created_at: now,
          sync_status: 0,
        },
      });
    }

    const gstAmount = totalCgst + totalSgst + totalIgst;
    const preBillNet = subtotal - totalDiscountAmount + gstAmount;
    const billDiscountAmount = billData.billDiscountPercent > 0
      ? Math.round(preBillNet * billData.billDiscountPercent / 100)
      : 0;
    const rawNet = preBillNet - billDiscountAmount;
    const { rounded, roundOff } = roundToNearestRupee(rawNet);

    // Payment status: credit = 'credit', everything else = 'paid'
    const paymentStatus = billData.paymentMode === 'credit' ? 'credit' : 'paid';
    const paymentAmount = billData.paymentMode === 'credit' ? 0 : rounded;

    const sale = {
      id: saleId,
      invoice_no: null, // Server assigns final sequential number on sync
      local_invoice_no: invoiceNo,
      customer_id: billData.customerId || null,
      customer_name: sanitizeText(billData.customerName || 'Walk-in'),
      sale_date: now,
      subtotal,
      discount_amount: totalDiscountAmount + billDiscountAmount,
      gst_amount: gstAmount,
      cgst_amount: totalCgst,
      sgst_amount: totalSgst,
      igst_amount: totalIgst,
      round_off: roundOff,
      net_amount: rounded,
      payment_mode: billData.paymentMode || 'cash',
      payment_status: paymentStatus,
      payment_amount: paymentAmount,
      is_return: 0,
      original_sale_id: null,
      return_reason: null,
      has_schedule_h1: hasScheduleH1,
      has_schedule_x: hasScheduleX,
      prescriber_name: billData.prescriberName ? sanitizeText(billData.prescriberName) : null,
      prescriber_address: billData.prescriberAddress ? sanitizeText(billData.prescriberAddress) : null,
      prescriber_reg_no: billData.prescriberRegNo ? sanitizeText(billData.prescriberRegNo) : null,
      patient_name: billData.patientName ? sanitizeText(billData.patientName) : null,
      patient_address: billData.patientAddress ? sanitizeText(billData.patientAddress) : null,
      notes: billData.notes ? sanitizeText(billData.notes) : null,
      is_deleted: 0,
      is_edited: 0,
      created_by: billData.createdBy || null,
      device_id: billData.deviceId || null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
      // Internal field for transaction (stripped by adapter on browser)
      _newCounter: newCounter,
    };

    await salesStorageAdapter.saveSaleTransaction(sale, processedItems, batchOps);

    // Lazy-push the medicines and batches referenced by this sale so the
    // server-side sale_items FKs can resolve. Brand-seeded / master-DB rows
    // typically have sync_status=0 and were never enqueued by the seeder.
    try {
      const seenMed = new Set();
      const seenBatch = new Set();
      for (const item of processedItems) {
        if (item.medicine_id && !seenMed.has(item.medicine_id)) {
          seenMed.add(item.medicine_id);
          const med = await medicineStorageAdapter.getMedicineById(item.medicine_id);
          if (med && med.sync_status === 0) {
            syncService.enqueue('medicines', med.id, 'insert', med).catch(() => {});
          }
        }
        if (item.batch_id && !seenBatch.has(item.batch_id)) {
          seenBatch.add(item.batch_id);
          const batch = await medicineStorageAdapter.getBatchById(item.batch_id);
          if (batch && batch.sync_status === 0) {
            syncService.enqueue('medicine_batches', batch.id, 'insert', batch).catch(() => {});
          }
        }
      }
    } catch { /* best-effort */ }

    // Enqueue for sync (best effort — does not fail the sale if this throws)
    syncService.enqueue('sales', sale.id, 'insert', sale).catch(() => {});

    return { sale, items: processedItems };
  },

  async createSalesReturn(originalSaleId, returnLineItems, reason) {
    const now = nowISO();
    const returnId = generateUUID();
    const safeReason = reason ? sanitizeText(reason) : null;

    const originalSale = await salesStorageAdapter.getSaleById(originalSaleId);
    if (!originalSale) throw new Error('Original sale not found');

    // Generate return invoice number
    const { invoiceNo: returnInvoiceNo, newCounter } = await salesStorageAdapter.getNextInvoiceNumber();

    const returnItems = [];
    const returnBatchOps = [];
    let subtotal = 0;
    let totalDiscountAmount = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;

    // Recalculate all amounts based on return_qty so partial returns are accurate.
    const pharmacyState = usePharmacyStore.getState().pharmacy?.state || '';

    for (const line of returnLineItems) {
      const itemId = generateUUID();
      const calc = calculateLineItem(
        line.selling_rate,
        line.return_qty,
        line.discount_percent || 0,
        line.gst_percent || 0,
        pharmacyState,
        null // walk-in / intra-state (same as original sale)
      );
      subtotal += calc.gross;
      totalDiscountAmount += calc.discountAmount;
      totalCgst += calc.cgst;
      totalSgst += calc.sgst;
      totalIgst += calc.igst;

      returnItems.push({
        id: itemId,
        sale_id: returnId,
        medicine_id: line.medicine_id,
        batch_id: line.batch_id,
        medicine_name: line.medicine_name,
        batch_no: line.batch_no,
        expiry_date: line.expiry_date,
        hsn_code: line.hsn_code || null,
        schedule_type: line.schedule_type || 'NONE',
        qty: line.return_qty,
        mrp: line.mrp,
        selling_rate: line.selling_rate,
        discount_percent: line.discount_percent || 0,
        discount_amount: calc.discountAmount,
        gst_percent: line.gst_percent || 0,
        cgst_amount: calc.cgst,
        sgst_amount: calc.sgst,
        igst_amount: calc.igst,
        total_amount: calc.totalAmount,
        created_at: now,
        sync_status: 0,
      });

      // Get current stock for logging
      const batch = await salesStorageAdapter.getBatchById(line.batch_id);
      const stockBefore = batch?.stock_qty || 0;

      returnBatchOps.push({
        batchId: line.batch_id,
        qtyRestore: line.return_qty,
        updatedAt: now,
        stockLog: {
          id: generateUUID(),
          medicine_id: line.medicine_id,
          batch_id: line.batch_id,
          log_type: 'return_in',
          reference_type: 'sale_item',
          reference_id: itemId,
          qty_change: line.return_qty,
          stock_before: stockBefore,
          stock_after: stockBefore + line.return_qty,
          reason: safeReason,
          created_by: null,
          created_at: now,
          sync_status: 0,
        },
      });
    }

    const gstAmount = totalCgst + totalSgst + totalIgst;
    const rawNet = subtotal - totalDiscountAmount + gstAmount;
    const { rounded, roundOff } = roundToNearestRupee(rawNet);

    const returnSale = {
      id: returnId,
      invoice_no: null,
      local_invoice_no: `RET-${returnInvoiceNo}`,
      customer_id: originalSale.customer_id || null,
      customer_name: originalSale.customer_name || 'Walk-in',
      sale_date: now,
      subtotal,
      discount_amount: totalDiscountAmount,
      gst_amount: gstAmount,
      cgst_amount: totalCgst,
      sgst_amount: totalSgst,
      igst_amount: totalIgst,
      round_off: roundOff,
      net_amount: rounded,
      payment_mode: originalSale.payment_mode || 'cash',
      payment_status: 'paid',
      payment_amount: rounded,
      is_return: 1,
      original_sale_id: originalSaleId,
      return_reason: safeReason,
      has_schedule_h1: 0,
      has_schedule_x: 0,
      prescriber_name: null,
      prescriber_address: null,
      prescriber_reg_no: null,
      patient_name: null,
      patient_address: null,
      notes: `Return: ${safeReason || ''}`,
      is_deleted: 0,
      is_edited: 0,
      created_by: null,
      device_id: null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
      _newCounter: newCounter,
    };

    await salesStorageAdapter.saveSalesReturn(returnSale, returnItems, returnBatchOps);
    return { sale: returnSale, items: returnItems };
  },

  // ── Customers ──

  async searchCustomers(query) {
    return salesStorageAdapter.searchCustomers(query);
  },

  async createCustomer(data) {
    const now = nowISO();
    const customer = {
      id: generateUUID(),
      name: data.name.trim(),
      phone: data.phone?.trim() || null,
      address: data.address?.trim() || null,
      credit_limit: data.credit_limit || 0,
      outstanding_amount: 0,
      is_deleted: 0,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };
    const sanitizedCustomer = {
      ...customer,
      name: sanitizeText(customer.name),
      phone: customer.phone ? sanitizeText(customer.phone) : null,
      address: customer.address ? sanitizeText(customer.address) : null,
    };
    await salesStorageAdapter.createCustomer(sanitizedCustomer);
    syncService.enqueue('customers', sanitizedCustomer.id, 'insert', sanitizedCustomer).catch(() => {});
    return sanitizedCustomer;
  },

  async updateCustomer(id, data) {
    const now = nowISO();
    const updates = {
      name: sanitizeText(data.name.trim()),
      phone: data.phone?.trim() ? sanitizeText(data.phone.trim()) : null,
      address: data.address?.trim() ? sanitizeText(data.address.trim()) : null,
      credit_limit: data.credit_limit || 0,
      updated_at: now,
    };
    await salesStorageAdapter.updateCustomer(id, updates);
    syncService.enqueue('customers', id, 'update', { id, ...updates }).catch(() => {});
    return updates;
  },

  async deleteCustomer(id) {
    const now = nowISO();
    await salesStorageAdapter.deleteCustomer(id, now);
    syncService.enqueue('customers', id, 'delete', { id }).catch(() => {});
  },

  async getAllCustomers(opts) {
    return salesStorageAdapter.getAllCustomers(opts);
  },

  async getCustomerById(id) {
    return salesStorageAdapter.getCustomerById(id);
  },
};

export default salesService;
