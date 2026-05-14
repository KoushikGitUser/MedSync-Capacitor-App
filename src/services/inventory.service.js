import { medicineStorageAdapter } from './medicine-storage-adapter';
import { inventoryStorageAdapter } from './inventory-storage-adapter';
import { generateUUID } from '@/utils/uuid';
import { nowISO } from '@/utils/date';
import { INVENTORY_PAGE_SIZE } from '@/constants/inventory-options';

const inventoryService = {
  async getStockSummary() {
    return inventoryStorageAdapter.getStockSummary();
  },

  async searchInventory(query, { filter = 'all', page = 1 } = {}) {
    return medicineStorageAdapter.searchMedicines(query, {
      filter,
      page,
      limit: INVENTORY_PAGE_SIZE,
    });
  },

  async getBatchesForMedicine(medicineId) {
    return medicineStorageAdapter.getBatchesByMedicine(medicineId);
  },

  async adjustStock(batchId, newQty, reason, createdBy) {
    const batch = await medicineStorageAdapter.getBatchById(batchId);
    if (!batch) throw new Error('Batch not found');

    const stockBefore = batch.stock_qty || 0;
    const qtyChange = newQty - stockBefore;

    if (qtyChange === 0) throw new Error('NO_CHANGE');

    const now = nowISO();
    const logId = generateUUID();

    const stockLog = {
      id: logId,
      medicine_id: batch.medicine_id,
      batch_id: batchId,
      log_type: 'adjustment',
      reference_type: 'adjustment',
      reference_id: logId,
      qty_change: qtyChange,
      stock_before: stockBefore,
      stock_after: newQty,
      reason,
      created_by: createdBy,
      created_at: now,
      sync_status: 0,
    };

    await inventoryStorageAdapter.saveAdjustmentTransaction(batchId, newQty, stockLog);
    return { stockBefore, stockAfter: newQty, qtyChange };
  },

  async getLowStockMedicines() {
    return inventoryStorageAdapter.getLowStockMedicines();
  },

  async createPurchaseOrder(supplierId, items, notes, createdBy) {
    const now = nowISO();
    const poId = generateUUID();
    const poNumber = await inventoryStorageAdapter.getNextPoNumber();

    let totalAmount = 0;
    const poItems = items.map((item) => {
      const itemTotal = (item.orderQty || 0) * (item.lastPurchaseRate || 0);
      totalAmount += itemTotal;
      return {
        id: generateUUID(),
        po_id: poId,
        medicine_id: item.medicineId,
        required_qty: item.orderQty,
        current_stock: item.currentStock,
        estimated_rate: item.lastPurchaseRate || 0,
        notes: null,
        created_at: now,
      };
    });

    const po = {
      id: poId,
      supplier_id: supplierId,
      po_number: poNumber,
      po_date: now,
      status: 'pending',
      total_amount: totalAmount,
      notes: notes || null,
      is_deleted: 0,
      created_by: createdBy,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    await inventoryStorageAdapter.savePurchaseOrder(po, poItems);
    return { poId, poNumber };
  },

  async getPendingPurchaseOrders() {
    return inventoryStorageAdapter.getPendingPurchaseOrders();
  },

  async getAllPurchaseOrders() {
    return inventoryStorageAdapter.getAllPurchaseOrders();
  },

  async getPurchaseOrderById(poId) {
    return inventoryStorageAdapter.getPurchaseOrderById(poId);
  },

  async getPurchaseOrderItems(poId) {
    return inventoryStorageAdapter.getPurchaseOrderItems(poId);
  },

  async cancelPurchaseOrder(poId) {
    return inventoryStorageAdapter.updatePoStatus(poId, 'cancelled', nowISO());
  },
};

export default inventoryService;
