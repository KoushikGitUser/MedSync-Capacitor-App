import { db } from './db';

function isNative() { return db.isReady(); }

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

function matchesSearch(supplier, query) {
  if (!query) return true;
  const q = query.toLowerCase();
  const fields = [supplier.name, supplier.contact_person, supplier.phone, supplier.gstin];
  return fields.some((f) => f && f.toLowerCase().includes(q));
}

export const supplierStorageAdapter = {
  // ── Search & List ──

  async searchSuppliers(query, { page = 1, limit = 20 } = {}) {
    if (isNative()) {
      const baseWhere = 'is_active = 1 AND is_deleted = 0';
      let countSql, dataSql;
      const params = [];

      if (query && query.trim()) {
        const q = `%${query.trim()}%`;
        countSql = `SELECT COUNT(*) as count FROM suppliers WHERE ${baseWhere} AND (name LIKE ? COLLATE NOCASE OR contact_person LIKE ? COLLATE NOCASE OR phone LIKE ? OR gstin LIKE ?)`;
        dataSql = `SELECT * FROM suppliers WHERE ${baseWhere} AND (name LIKE ? COLLATE NOCASE OR contact_person LIKE ? COLLATE NOCASE OR phone LIKE ? OR gstin LIKE ?) ORDER BY name COLLATE NOCASE LIMIT ? OFFSET ?`;
        params.push(q, q, q, q);
      } else {
        countSql = `SELECT COUNT(*) as count FROM suppliers WHERE ${baseWhere}`;
        dataSql = `SELECT * FROM suppliers WHERE ${baseWhere} ORDER BY name COLLATE NOCASE LIMIT ? OFFSET ?`;
      }

      const offset = (page - 1) * limit;
      const countParams = query && query.trim() ? [params[0], params[1], params[2], params[3]] : [];
      const countRows = await db.query(countSql, countParams);
      const totalCount = countRows[0]?.count || 0;

      const dataParams = [...(query && query.trim() ? params : []), limit, offset];
      const suppliers = await db.query(dataSql, dataParams);

      return { suppliers, totalCount };
    }

    // Browser fallback
    const all = (lsGet(LS_SUPPLIERS) || []).filter((s) => s.is_active && !s.is_deleted);
    let filtered = all.filter((s) => matchesSearch(s, query));
    filtered.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

    const totalCount = filtered.length;
    const offset = (page - 1) * limit;
    const suppliers = filtered.slice(offset, offset + limit);

    return { suppliers, totalCount };
  },

  // ── All Active (for dropdowns) ──

  async getAllActiveSuppliers() {
    if (isNative()) {
      return db.query('SELECT * FROM suppliers WHERE is_active = 1 AND is_deleted = 0 ORDER BY name COLLATE NOCASE');
    }
    const all = lsGet(LS_SUPPLIERS) || [];
    return all
      .filter((s) => s.is_active && !s.is_deleted)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  },

  // ── Single Supplier ──

  async getSupplierById(id) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM suppliers WHERE id = ? AND is_deleted = 0', [id]);
      return rows[0] || null;
    }
    const suppliers = lsGet(LS_SUPPLIERS) || [];
    return suppliers.find((s) => s.id === id && !s.is_deleted) || null;
  },

  // ── CRUD ──

  async createSupplier(data) {
    if (isNative()) {
      const fields = [
        'id', 'name', 'contact_person', 'phone', 'email', 'gstin',
        'drug_license_no', 'address', 'city', 'state', 'opening_balance', 'outstanding_amount',
        'entity_type', 'ocr_template', 'is_active', 'is_deleted', 'created_at', 'updated_at', 'sync_status',
      ];
      const placeholders = fields.map(() => '?').join(', ');
      const values = fields.map((f) => data[f] ?? null);
      await db.run(`INSERT INTO suppliers (${fields.join(', ')}) VALUES (${placeholders})`, values);
      return;
    }
    const suppliers = lsGet(LS_SUPPLIERS) || [];
    suppliers.push(data);
    lsSet(LS_SUPPLIERS, suppliers);
  },

  async updateSupplier(id, fields) {
    if (isNative()) {
      const keys = Object.keys(fields);
      const setClause = keys.map((k) => `${k} = ?`).join(', ');
      const values = [...keys.map((k) => fields[k]), id];
      await db.run(`UPDATE suppliers SET ${setClause} WHERE id = ?`, values);
      return;
    }
    const suppliers = lsGet(LS_SUPPLIERS) || [];
    const idx = suppliers.findIndex((s) => s.id === id);
    if (idx !== -1) {
      suppliers[idx] = { ...suppliers[idx], ...fields };
      lsSet(LS_SUPPLIERS, suppliers);
    }
  },

  async deleteSupplier(id) {
    const now = new Date().toISOString();
    await this.updateSupplier(id, { is_deleted: 1, is_active: 0, updated_at: now });
  },

  // ── Outstanding ──

  async updateOutstanding(id, amountChange) {
    if (isNative()) {
      await db.run(
        'UPDATE suppliers SET outstanding_amount = outstanding_amount + ?, updated_at = ?, sync_status = 0 WHERE id = ?',
        [amountChange, new Date().toISOString(), id]
      );
      return;
    }
    const suppliers = lsGet(LS_SUPPLIERS) || [];
    const idx = suppliers.findIndex((s) => s.id === id);
    if (idx !== -1) {
      suppliers[idx].outstanding_amount = (suppliers[idx].outstanding_amount || 0) + amountChange;
      suppliers[idx].updated_at = new Date().toISOString();
      lsSet(LS_SUPPLIERS, suppliers);
    }
  },
};
