import { Capacitor } from '@capacitor/core';
import { db } from './db';

const isNative = Capacitor.isNativePlatform();

const LS_ORDERS = 'medsync:sales_orders';
const LS_ORDER_ITEMS = 'medsync:sales_order_items';
const LS_PARTIES = 'medsync:parties';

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

const ORDER_STATUSES = ['draft', 'confirmed', 'partially_invoiced', 'invoiced', 'cancelled'];

export const orderStorageAdapter = {
  // ── Search / List ──

  async searchOrders(query, { status = 'all', page = 1, limit = 20 } = {}) {
    if (isNative) {
      let where = '1=1';
      const params = [];
      if (status && status !== 'all') {
        where += ' AND so.status = ?';
        params.push(status);
      }
      if (query && query.trim()) {
        const q = `%${query.trim()}%`;
        where += ' AND (p.name LIKE ? COLLATE NOCASE OR so.order_no LIKE ? COLLATE NOCASE)';
        params.push(q, q);
      }
      const countRows = await db.query(
        `SELECT COUNT(*) as count FROM sales_orders so LEFT JOIN parties p ON so.party_id = p.id WHERE ${where}`,
        params
      );
      const totalCount = countRows[0]?.count || 0;
      const offset = (page - 1) * limit;
      const rows = await db.query(
        `SELECT so.*, p.name as party_name FROM sales_orders so LEFT JOIN parties p ON so.party_id = p.id WHERE ${where} ORDER BY so.order_date DESC, so.created_at DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
      );
      return { orders: rows, totalCount };
    }

    const all = lsGet(LS_ORDERS) || [];
    const parties = lsGet(LS_PARTIES) || [];
    const partyMap = Object.fromEntries(parties.map((p) => [p.id, p]));
    let filtered = all;
    if (status && status !== 'all') filtered = filtered.filter((o) => o.status === status);
    if (query && query.trim()) {
      const q = query.toLowerCase();
      filtered = filtered.filter((o) => {
        const pName = partyMap[o.party_id]?.name || '';
        return pName.toLowerCase().includes(q) || (o.order_no || '').toLowerCase().includes(q);
      });
    }
    filtered.sort((a, b) => (b.order_date || '').localeCompare(a.order_date || ''));
    const totalCount = filtered.length;
    const offset = (page - 1) * limit;
    return {
      orders: filtered.slice(offset, offset + limit).map((o) => ({ ...o, party_name: partyMap[o.party_id]?.name || '' })),
      totalCount,
    };
  },

  async getOrderById(id) {
    if (isNative) {
      const rows = await db.query(
        'SELECT so.*, p.name as party_name, p.state as party_state, p.state_code as party_state_code FROM sales_orders so LEFT JOIN parties p ON so.party_id = p.id WHERE so.id = ?',
        [id]
      );
      return rows[0] || null;
    }
    const orders = lsGet(LS_ORDERS) || [];
    const order = orders.find((o) => o.id === id) || null;
    if (!order) return null;
    const parties = lsGet(LS_PARTIES) || [];
    const party = parties.find((p) => p.id === order.party_id);
    return { ...order, party_name: party?.name || '', party_state: party?.state || '', party_state_code: party?.state_code || '' };
  },

  async getOrderItems(orderId) {
    if (isNative) {
      return db.query('SELECT * FROM sales_order_items WHERE order_id = ? ORDER BY created_at', [orderId]);
    }
    const items = lsGet(LS_ORDER_ITEMS) || [];
    return items.filter((i) => i.order_id === orderId);
  },

  async saveOrder(order, items) {
    if (isNative) {
      const statements = [];
      const oFields = [
        'id', 'order_no', 'party_id', 'order_date', 'expected_delivery',
        'salesman_id', 'status', 'total_amount', 'notes', 'created_by',
        'created_at', 'updated_at', 'sync_status',
      ];
      statements.push({
        statement: `INSERT INTO sales_orders (${oFields.join(', ')}) VALUES (${oFields.map(() => '?').join(', ')})`,
        values: oFields.map((f) => order[f] ?? null),
      });
      for (const item of items) {
        const iFields = ['id', 'order_id', 'medicine_id', 'medicine_name', 'qty', 'invoiced_qty', 'selling_rate', 'gst_percent', 'total_amount', 'created_at', 'sync_status'];
        statements.push({
          statement: `INSERT INTO sales_order_items (${iFields.join(', ')}) VALUES (${iFields.map(() => '?').join(', ')})`,
          values: iFields.map((f) => item[f] ?? null),
        });
      }
      await db.executeTransaction(statements);
      return;
    }
    const orders = lsGet(LS_ORDERS) || [];
    orders.push(order);
    lsSet(LS_ORDERS, orders);
    const existingItems = lsGet(LS_ORDER_ITEMS) || [];
    existingItems.push(...items);
    lsSet(LS_ORDER_ITEMS, existingItems);
  },

  async updateOrderStatus(id, status, updatedAt) {
    if (isNative) {
      await db.run('UPDATE sales_orders SET status = ?, updated_at = ?, sync_status = 0 WHERE id = ?', [status, updatedAt, id]);
      return;
    }
    const orders = lsGet(LS_ORDERS) || [];
    const idx = orders.findIndex((o) => o.id === id);
    if (idx !== -1) {
      orders[idx].status = status;
      orders[idx].updated_at = updatedAt;
      lsSet(LS_ORDERS, orders);
    }
  },

  async updateItemInvoicedQty(itemId, addQty, updatedAt) {
    if (isNative) {
      await db.run('UPDATE sales_order_items SET invoiced_qty = invoiced_qty + ? WHERE id = ?', [addQty, itemId]);
      return;
    }
    const items = lsGet(LS_ORDER_ITEMS) || [];
    const idx = items.findIndex((i) => i.id === itemId);
    if (idx !== -1) {
      items[idx].invoiced_qty = (items[idx].invoiced_qty || 0) + addQty;
      lsSet(LS_ORDER_ITEMS, items);
    }
  },

  async getNextOrderNo() {
    if (isNative) {
      const rows = await db.query('SELECT COUNT(*) as count FROM sales_orders');
      const count = (rows[0]?.count || 0) + 1;
      return `SO-${String(count).padStart(4, '0')}`;
    }
    const count = parseInt(localStorage.getItem('medsync:order_counter') || '0') + 1;
    localStorage.setItem('medsync:order_counter', String(count));
    return `SO-${String(count).padStart(4, '0')}`;
  },
};
