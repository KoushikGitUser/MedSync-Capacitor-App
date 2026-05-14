import { collectionStorageAdapter } from './collection-storage-adapter';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';

export const collectionService = {
  async createReceipt(data) {
    const now = new Date().toISOString();
    const receiptNo = await collectionStorageAdapter.getNextReceiptNo();

    // Build allocation objects
    const allocations = (data.allocations || [])
      .filter((a) => a.amount > 0)
      .map((a) => ({
        id: generateUUID(),
        receipt_id: null, // filled below
        invoice_id: a.invoice_id,
        amount: a.amount,
        created_at: now,
      }));

    const totalAllocated = allocations.reduce((s, a) => s + a.amount, 0);
    const receiptId = generateUUID();

    const receipt = {
      id: receiptId,
      receipt_no: receiptNo,
      party_id: data.partyId,
      receipt_date: data.receiptDate || now.slice(0, 10),
      amount: totalAllocated || data.amount || 0,
      payment_mode: data.paymentMode || 'cash',
      reference_no: data.referenceNo || null,
      notes: data.notes || null,
      created_by: data.createdBy || null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    const allocsWithId = allocations.map((a) => ({ ...a, receipt_id: receiptId }));

    await collectionStorageAdapter.saveReceiptTransaction(receipt, allocsWithId);

    // Enqueue for sync (best effort)
    syncService.enqueue('receipts', receipt.id, 'insert', receipt).catch(() => {});
    for (const alloc of allocsWithId) {
      syncService.enqueue('receipt_allocations', alloc.id, 'insert', alloc).catch(() => {});
    }

    return receipt;
  },

  async searchReceipts(partyId, options) {
    return collectionStorageAdapter.searchReceipts(partyId, options);
  },

  async getPartyLedger(partyId, options) {
    return collectionStorageAdapter.getPartyLedger(partyId, options);
  },

  async getUnpaidInvoices(partyId) {
    return collectionStorageAdapter.getUnpaidInvoices(partyId);
  },

  async getAgingReport() {
    return collectionStorageAdapter.getAgingData();
  },
};

export default collectionService;
