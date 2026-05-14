import { wholesaleStorageAdapter } from './wholesale-storage-adapter';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';
import { nowISO } from '@/utils/date';
import { calculateLineItem } from '@/utils/gst-calculator';

const INVOICE_PAGE_SIZE = 20;

const wholesaleService = {
  async searchInvoices(query = '', { filter = 'all', page = 1 } = {}) {
    const { invoices, totalCount } = await wholesaleStorageAdapter.searchInvoices(query, {
      filter,
      page,
      limit: INVOICE_PAGE_SIZE,
    });
    const totalPages = Math.max(1, Math.ceil(totalCount / INVOICE_PAGE_SIZE));
    return { invoices, totalCount, totalPages };
  },

  async getInvoiceDetail(id) {
    const invoice = await wholesaleStorageAdapter.getInvoiceById(id);
    if (!invoice) return null;
    const items = await wholesaleStorageAdapter.getInvoiceItems(id);
    return { invoice, items };
  },

  async getFIFOBatch(medicineId) {
    return wholesaleStorageAdapter.getFIFOBatch(medicineId);
  },

  /**
   * Create a wholesale B2B invoice.
   * Decrements batch stock (opposite of purchase which increments).
   * Updates party outstanding.
   */
  async createInvoice(headerData, lineItems, pharmacyState) {
    const now = nowISO();
    const invoiceId = generateUUID();
    const partyState = headerData.partyState || null;

    const localInvoiceNo = await wholesaleStorageAdapter.getNextInvoiceNo();

    const processedItems = [];
    const batchOps = [];
    let totalAmount = 0;
    let totalDiscountAmount = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;

    for (const line of lineItems) {
      const billQty = (line.qty || 0) + (line.freeQty || 0);
      const calc = calculateLineItem(
        line.sellingRate,
        line.qty,
        line.tradeDiscount || 0,
        line.gstPercent || 0,
        pharmacyState,
        partyState
      );

      totalAmount += calc.gross;
      totalDiscountAmount += calc.discountAmount;
      totalCgst += calc.cgst;
      totalSgst += calc.sgst;
      totalIgst += calc.igst;

      // Use the FIFO batch provided from the form
      const batchId = line.batchId;
      const stockBefore = line.stockBefore || 0;

      const itemId = generateUUID();

      batchOps.push({
        batchId,
        qtyReduce: billQty,
        updatedAt: now,
        stockLog: {
          id: generateUUID(),
          medicine_id: line.medicineId,
          batch_id: batchId,
          log_type: 'sale',
          reference_type: 'wholesale_invoice_item',
          reference_id: itemId,
          qty_change: -billQty,
          stock_before: stockBefore,
          stock_after: Math.max(0, stockBefore - billQty),
          reason: null,
          created_by: headerData.createdBy || null,
          created_at: now,
          sync_status: 0,
        },
      });

      processedItems.push({
        id: itemId,
        invoice_id: invoiceId,
        medicine_id: line.medicineId,
        medicine_name: line.medicineName,
        batch_id: batchId,
        batch_no: line.batchNo,
        expiry_date: line.expiryDate || null,
        hsn_code: line.hsnCode || null,
        qty: line.qty,
        free_qty: line.freeQty || 0,
        mrp: line.mrp,
        selling_rate: line.sellingRate,
        trade_discount: line.tradeDiscount || 0,
        gst_percent: line.gstPercent || 0,
        cgst_amount: calc.cgst,
        sgst_amount: calc.sgst,
        igst_amount: calc.igst,
        total_amount: calc.totalAmount,
        qty_unit: line.qtyUnit || 'piece',
        original_qty: line.originalQty || line.qty,
        pack_size: line.packSize || 1,
        created_at: now,
        sync_status: 0,
      });
    }

    const gstAmount = totalCgst + totalSgst + totalIgst;
    const netAmount = totalAmount - totalDiscountAmount + gstAmount;
    const paymentAmount = headerData.paymentAmount || 0;
    let paymentStatus = 'unpaid';
    if (headerData.paymentMode !== 'credit') {
      // Non-credit payment modes are considered fully paid
      paymentStatus = 'paid';
    } else if (paymentAmount >= netAmount && netAmount > 0) {
      paymentStatus = 'paid';
    } else if (paymentAmount > 0) {
      paymentStatus = 'partial';
    }

    const invoice = {
      id: invoiceId,
      invoice_no: null,
      local_invoice_no: localInvoiceNo,
      party_id: headerData.partyId,
      invoice_date: headerData.invoiceDate,
      total_amount: totalAmount,
      discount_amount: totalDiscountAmount,
      gst_amount: gstAmount,
      cgst_amount: totalCgst,
      sgst_amount: totalSgst,
      igst_amount: totalIgst,
      net_amount: netAmount,
      payment_mode: headerData.paymentMode || 'credit',
      payment_status: paymentStatus,
      payment_amount: paymentAmount,
      eway_bill_no: headerData.ewayBillNo?.trim() || null,
      notes: headerData.notes?.trim() || null,
      is_credit_note: 0,
      original_invoice_id: null,
      return_reason: null,
      is_deleted: 0,
      created_by: headerData.createdBy || null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    await wholesaleStorageAdapter.saveInvoiceTransaction(invoice, processedItems, batchOps);

    // Enqueue for sync (best effort)
    syncService.enqueue('wholesale_invoices', invoice.id, 'insert', invoice).catch(() => {});
    for (const item of processedItems) {
      syncService.enqueue('wholesale_invoice_items', item.id, 'insert', item).catch(() => {});
    }

    return { invoice, items: processedItems };
  },

  async deleteInvoice(id) {
    await wholesaleStorageAdapter.deleteInvoice(id);
    syncService.enqueue('wholesale_invoices', id, 'delete', { id }).catch(() => {});
  },

  async updateInvoice(id, { notes, ewayBillNo, invoiceDate }) {
    const now = nowISO();
    const updates = {
      notes: notes?.trim() || null,
      eway_bill_no: ewayBillNo?.trim() || null,
      invoice_date: invoiceDate,
      updated_at: now,
    };
    await wholesaleStorageAdapter.updateInvoiceHeader(id, updates);
    syncService.enqueue('wholesale_invoices', id, 'update', { id, ...updates }).catch(() => {});
  },

  async createCreditNote({ originalInvoiceId, partyId, pharmacyState, partyState, returnItems, returnReason, createdBy }) {
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const creditNoteId = generateUUID();

    let totalGross = 0, totalDiscountAmount = 0, totalGst = 0, totalCgst = 0, totalSgst = 0, totalIgst = 0;
    const processedItems = [];
    const batchRestoreOps = [];

    for (const ri of returnItems) {
      const calc = calculateLineItem(
        ri.selling_rate,
        ri.return_qty,
        ri.trade_discount,
        ri.gst_percent,
        pharmacyState,
        partyState || null
      );

      // BUG FIX: accumulate gross (pre-discount) and discountAmount separately,
      // matching regular invoice convention where total_amount = sum of gross values.
      totalGross += calc.gross;
      totalDiscountAmount += calc.discountAmount;
      totalGst += calc.totalTax;
      totalCgst += calc.cgst;
      totalSgst += calc.sgst;
      totalIgst += calc.igst;

      processedItems.push({
        id: generateUUID(),
        invoice_id: creditNoteId,
        medicine_id: ri.medicine_id,
        medicine_name: ri.medicine_name,
        batch_id: ri.batch_id,
        batch_no: ri.batch_no,
        expiry_date: ri.expiry_date || null,
        hsn_code: ri.hsn_code || null,
        qty: ri.return_qty,
        free_qty: 0,
        mrp: ri.mrp,
        selling_rate: ri.selling_rate,
        trade_discount: ri.trade_discount,
        gst_percent: ri.gst_percent,
        cgst_amount: calc.cgst,
        sgst_amount: calc.sgst,
        igst_amount: calc.igst,
        total_amount: calc.totalAmount,
        created_at: now,
        sync_status: 0,
      });

      batchRestoreOps.push({
        batchId: ri.batch_id,
        qtyRestore: ri.return_qty,
        updatedAt: now,
        stockLog: {
          id: generateUUID(),
          medicine_id: ri.medicine_id,
          batch_id: ri.batch_id,
          log_type: 'sale_return',
          reference_type: 'credit_note',
          reference_id: creditNoteId,
          qty_change: ri.return_qty,
          stock_before: null,
          stock_after: null,
          reason: returnReason || 'Credit note return',
          created_by: createdBy || null,
          created_at: now,
          sync_status: 0,
        },
      });
    }

    // BUG FIX: netAmount must equal gross - discount + GST (taxable + GST),
    // consistent with how regular invoices compute net_amount.
    const totalTaxable = totalGross - totalDiscountAmount;
    const netAmount = totalTaxable + totalGst;
    const creditNoteNo = await wholesaleStorageAdapter.getNextCreditNoteNo();

    const creditNote = {
      id: creditNoteId,
      invoice_no: null,
      local_invoice_no: creditNoteNo,
      party_id: partyId,
      invoice_date: today,
      // BUG FIX: total_amount stores pre-discount gross (matching regular invoice convention).
      total_amount: totalGross,
      discount_amount: totalDiscountAmount,
      gst_amount: totalGst,
      cgst_amount: totalCgst,
      sgst_amount: totalSgst,
      igst_amount: totalIgst,
      net_amount: netAmount,
      payment_mode: 'credit',
      payment_status: 'paid',
      payment_amount: netAmount,
      eway_bill_no: null,
      notes: returnReason || null,
      is_credit_note: 1,
      original_invoice_id: originalInvoiceId,
      return_reason: returnReason || null,
      is_deleted: 0,
      created_by: createdBy || null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    await wholesaleStorageAdapter.saveCreditNoteTransaction(creditNote, processedItems, batchRestoreOps);

    // Enqueue for sync (best effort) — credit notes flow through wholesale_invoices table
    syncService.enqueue('wholesale_invoices', creditNote.id, 'insert', creditNote).catch(() => {});
    for (const item of processedItems) {
      syncService.enqueue('wholesale_invoice_items', item.id, 'insert', item).catch(() => {});
    }

    return creditNote;
  },
};

export default wholesaleService;
