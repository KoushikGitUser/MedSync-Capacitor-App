import { deliveryStorageAdapter } from './delivery-storage-adapter';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';

export const deliveryService = {
  async createDelivery(data) {
    const now = new Date().toISOString();
    const challanNo = await deliveryStorageAdapter.getNextChallanNo();
    const deliveryId = generateUUID();
    const delivery = {
      id: deliveryId,
      invoice_id: data.invoiceId,
      challan_no: challanNo,
      dispatch_date: data.dispatchDate || now.slice(0, 10),
      dispatch_mode: data.dispatchMode || 'own_vehicle',
      vehicle_no: data.vehicleNo || null,
      driver_name: data.driverName || null,
      lr_no: data.lrNo || null,
      courier_name: data.courierName || null,
      tracking_no: data.trackingNo || null,
      contact_person: data.contactPerson || null,
      expected_delivery: data.expectedDelivery || null,
      status: 'dispatched',
      delivered_at: null,
      notes: data.notes || null,
      created_by: data.createdBy || null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    // Build delivery_items from selected items (partial dispatch)
    const deliveryItems = (data.selectedItems || [])
      .filter((si) => (si.dispatched_qty || 0) > 0)
      .map((si) => ({
        id: generateUUID(),
        delivery_id: deliveryId,
        invoice_item_id: si.invoice_item_id,
        medicine_name: si.medicine_name,
        dispatched_qty: si.dispatched_qty,
        created_at: now,
      }));

    await deliveryStorageAdapter.saveDeliveryWithItems(delivery, deliveryItems);

    // Enqueue for sync (best effort)
    syncService.enqueue('deliveries', delivery.id, 'insert', delivery).catch(() => {});
    for (const item of deliveryItems) {
      syncService.enqueue('delivery_items', item.id, 'insert', item).catch(() => {});
    }

    return { ...delivery, items: deliveryItems };
  },

  async getDeliveryItems(deliveryId) {
    return deliveryStorageAdapter.getDeliveryItems(deliveryId);
  },

  async searchDeliveries(options) {
    return deliveryStorageAdapter.searchDeliveries(options);
  },

  async getDeliveryById(id) {
    return deliveryStorageAdapter.getDeliveryById(id);
  },

  async getDeliveryByInvoiceId(invoiceId) {
    return deliveryStorageAdapter.getDeliveryByInvoiceId(invoiceId);
  },

  async markDelivered(id) {
    const now = new Date().toISOString();
    await deliveryStorageAdapter.updateStatus(id, 'delivered', now);
    syncService.enqueue('deliveries', id, 'update', { id, status: 'delivered', delivered_at: now, updated_at: now }).catch(() => {});
  },

  async markReturned(id) {
    const now = new Date().toISOString();
    await deliveryStorageAdapter.updateStatus(id, 'returned', now);
    syncService.enqueue('deliveries', id, 'update', { id, status: 'returned', updated_at: now }).catch(() => {});
  },
};

export default deliveryService;
