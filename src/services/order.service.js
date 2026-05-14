import { orderStorageAdapter } from './order-storage-adapter';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';

export const orderService = {
  async createOrder(headerData, lineItems) {
    const now = new Date().toISOString();
    const orderNo = await orderStorageAdapter.getNextOrderNo();
    const orderId = generateUUID();

    const order = {
      id: orderId,
      order_no: orderNo,
      party_id: headerData.partyId,
      order_date: headerData.orderDate || now.slice(0, 10),
      expected_delivery: headerData.expectedDelivery || null,
      salesman_id: headerData.salesmanId || null,
      status: 'confirmed',
      total_amount: lineItems.reduce((s, l) => s + (l.totalAmount || 0), 0),
      notes: headerData.notes || null,
      created_by: headerData.createdBy || null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    const items = lineItems.map((l) => ({
      id: generateUUID(),
      order_id: orderId,
      medicine_id: l.medicineId,
      medicine_name: l.medicineName,
      qty: l.qty,
      invoiced_qty: 0,
      selling_rate: l.sellingRate || 0,
      gst_percent: l.gstPercent || 0,
      total_amount: l.totalAmount || 0,
      created_at: now,
      sync_status: 0,
    }));

    await orderStorageAdapter.saveOrder(order, items);

    // Enqueue for sync (best effort)
    syncService.enqueue('sales_orders', order.id, 'insert', order).catch(() => {});
    for (const item of items) {
      syncService.enqueue('sales_order_items', item.id, 'insert', item).catch(() => {});
    }

    return { order, items };
  },

  async searchOrders(query, options) {
    return orderStorageAdapter.searchOrders(query, options);
  },

  async getOrderDetail(id) {
    const order = await orderStorageAdapter.getOrderById(id);
    if (!order) return null;
    const items = await orderStorageAdapter.getOrderItems(id);
    return { order, items };
  },

  async cancelOrder(id) {
    const now = new Date().toISOString();
    await orderStorageAdapter.updateOrderStatus(id, 'cancelled', now);
    syncService.enqueue('sales_orders', id, 'update', { id, status: 'cancelled', updated_at: now }).catch(() => {});
  },

  async confirmOrder(id) {
    const now = new Date().toISOString();
    await orderStorageAdapter.updateOrderStatus(id, 'confirmed', now);
    syncService.enqueue('sales_orders', id, 'update', { id, status: 'confirmed', updated_at: now }).catch(() => {});
  },

  /**
   * After converting an order to an invoice, update each order item's
   * invoiced_qty and recalculate the order status.
   * @param {string} orderId
   * @param {{ orderItemId: string, qty: number }[]} invoicedItems
   */
  async recordInvoicing(orderId, invoicedItems) {
    const now = new Date().toISOString();
    for (const { orderItemId, qty } of invoicedItems) {
      await orderStorageAdapter.updateItemInvoicedQty(orderItemId, qty, now);
      syncService.enqueue('sales_order_items', orderItemId, 'update', { id: orderItemId, invoiced_qty: qty, updated_at: now }).catch(() => {});
    }
    const allItems = await orderStorageAdapter.getOrderItems(orderId);
    const allInvoiced = allItems.every((i) => (i.invoiced_qty || 0) >= i.qty);
    const anyInvoiced = allItems.some((i) => (i.invoiced_qty || 0) > 0);
    const newStatus = allInvoiced ? 'invoiced' : anyInvoiced ? 'partially_invoiced' : 'confirmed';
    await orderStorageAdapter.updateOrderStatus(orderId, newStatus, now);
    syncService.enqueue('sales_orders', orderId, 'update', { id: orderId, status: newStatus, updated_at: now }).catch(() => {});
  },
};

export default orderService;
