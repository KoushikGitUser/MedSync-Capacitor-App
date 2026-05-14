import { db } from './db';

function isNative() { return db.isReady(); }
const LS_DELIVERIES = 'medsync:deliveries';
const LS_DELIVERY_ITEMS = 'medsync:delivery_items';
const LS_INVOICES = 'medsync:wholesale_invoices';

function lsGet(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
function lsSet(key, value) { localStorage.setItem(key, JSON.stringify(value)); }

export const deliveryStorageAdapter = {
  async searchDeliveries({ status = 'all', page = 1, limit = 20 } = {}) {
    if (isNative()) {
      const where = status && status !== 'all' ? 'd.status = ?' : '1=1';
      const params = status && status !== 'all' ? [status] : [];
      const countRows = await db.query(`SELECT COUNT(*) as count FROM deliveries d WHERE ${where}`, params);
      const totalCount = countRows[0]?.count || 0;
      const offset = (page - 1) * limit;
      const rows = await db.query(
        `SELECT d.*, wi.local_invoice_no, wi.party_id, p.name as party_name
         FROM deliveries d
         LEFT JOIN wholesale_invoices wi ON d.invoice_id = wi.id
         LEFT JOIN parties p ON wi.party_id = p.id
         WHERE ${where}
         ORDER BY d.dispatch_date DESC, d.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );
      return { deliveries: rows, totalCount };
    }

    const all = lsGet(LS_DELIVERIES) || [];
    const invoices = lsGet(LS_INVOICES) || [];
    const iMap = Object.fromEntries(invoices.map((i) => [i.id, i]));
    let filtered = status && status !== 'all' ? all.filter((d) => d.status === status) : all;
    filtered.sort((a, b) => (b.dispatch_date || '').localeCompare(a.dispatch_date || ''));
    const totalCount = filtered.length;
    const offset = (page - 1) * limit;
    return {
      deliveries: filtered.slice(offset, offset + limit).map((d) => ({
        ...d,
        local_invoice_no: iMap[d.invoice_id]?.local_invoice_no || '',
      })),
      totalCount,
    };
  },

  async getDeliveryById(id) {
    if (isNative()) {
      const rows = await db.query(
        `SELECT d.*, wi.local_invoice_no, wi.party_id, p.name as party_name
         FROM deliveries d
         LEFT JOIN wholesale_invoices wi ON d.invoice_id = wi.id
         LEFT JOIN parties p ON wi.party_id = p.id
         WHERE d.id = ?`,
        [id]
      );
      return rows[0] || null;
    }
    const all = lsGet(LS_DELIVERIES) || [];
    const delivery = all.find((d) => d.id === id) || null;
    if (!delivery) return null;
    const invoices = lsGet(LS_INVOICES) || [];
    const inv = invoices.find((i) => i.id === delivery.invoice_id);
    return { ...delivery, local_invoice_no: inv?.local_invoice_no || '' };
  },

  async getDeliveryByInvoiceId(invoiceId) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM deliveries WHERE invoice_id = ? LIMIT 1', [invoiceId]);
      return rows[0] || null;
    }
    const all = lsGet(LS_DELIVERIES) || [];
    return all.find((d) => d.invoice_id === invoiceId) || null;
  },

  async saveDelivery(delivery) {
    if (isNative()) {
      const fields = [
        'id', 'invoice_id', 'challan_no', 'dispatch_date',
        'dispatch_mode', 'vehicle_no', 'driver_name', 'lr_no',
        'courier_name', 'tracking_no', 'contact_person', 'expected_delivery',
        'status', 'delivered_at', 'notes',
        'created_by', 'created_at', 'updated_at', 'sync_status',
      ];
      await db.run(
        `INSERT OR REPLACE INTO deliveries (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => delivery[f] ?? null)
      );
      return;
    }
    const all = lsGet(LS_DELIVERIES) || [];
    const idx = all.findIndex((d) => d.id === delivery.id);
    if (idx !== -1) all[idx] = delivery; else all.push(delivery);
    lsSet(LS_DELIVERIES, all);
  },

  async updateStatus(id, status, updatedAt) {
    if (isNative()) {
      const deliveredAt = status === 'delivered' ? updatedAt : null;
      await db.run(
        'UPDATE deliveries SET status = ?, delivered_at = COALESCE(?, delivered_at), updated_at = ?, sync_status = 0 WHERE id = ?',
        [status, deliveredAt, updatedAt, id]
      );
      return;
    }
    const all = lsGet(LS_DELIVERIES) || [];
    const idx = all.findIndex((d) => d.id === id);
    if (idx !== -1) {
      all[idx].status = status;
      if (status === 'delivered') all[idx].delivered_at = updatedAt;
      all[idx].updated_at = updatedAt;
      lsSet(LS_DELIVERIES, all);
    }
  },

  async saveDeliveryWithItems(delivery, items) {
    await this.saveDelivery(delivery);

    if (!items || items.length === 0) return;

    if (isNative()) {
      const statements = items.map((item) => ({
        statement: 'INSERT INTO delivery_items (id, delivery_id, invoice_item_id, medicine_name, dispatched_qty, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        values: [item.id, item.delivery_id, item.invoice_item_id, item.medicine_name, item.dispatched_qty, item.created_at],
      }));
      await db.executeTransaction(statements);
      return;
    }

    const all = lsGet(LS_DELIVERY_ITEMS) || [];
    all.push(...items);
    lsSet(LS_DELIVERY_ITEMS, all);
  },

  async getDeliveryItems(deliveryId) {
    if (isNative()) {
      return db.query('SELECT * FROM delivery_items WHERE delivery_id = ?', [deliveryId]);
    }
    const all = lsGet(LS_DELIVERY_ITEMS) || [];
    return all.filter((i) => i.delivery_id === deliveryId);
  },

  async getNextChallanNo() {
    if (isNative()) {
      const rows = await db.query('SELECT COUNT(*) as count FROM deliveries');
      const count = (rows[0]?.count || 0) + 1;
      return `CH-${String(count).padStart(4, '0')}`;
    }
    const count = parseInt(localStorage.getItem('medsync:challan_counter') || '0') + 1;
    localStorage.setItem('medsync:challan_counter', String(count));
    return `CH-${String(count).padStart(4, '0')}`;
  },
};
