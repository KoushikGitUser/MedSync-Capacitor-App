import { db } from './db';

function isNative() { return db.isReady(); }

const LS_MEDICINES = 'medsync:medicines';
const LS_BATCHES = 'medsync:medicine_batches';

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

function matchesSearch(medicine, query) {
  if (!query) return true;
  // Split into words so "pantoprazole domperidone" finds a medicine whose combined
  // fields contain both words (mirrors FTS5 AND behaviour in native mode)
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const haystack = [medicine.name, medicine.generic_name, medicine.manufacturer, medicine.composition]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return words.every((w) => haystack.includes(w));
}

function computeStockInfo(medicineId, batches) {
  const medBatches = batches.filter(
    (b) => b.medicine_id === medicineId && b.is_active && !b.is_deleted
  );
  const totalStock = medBatches.reduce((sum, b) => sum + (b.stock_qty || 0), 0);
  const activeBatches = medBatches.length;
  const withStock = medBatches.filter((b) => b.stock_qty > 0);
  const nearestExpiry = withStock.length
    ? withStock.reduce((min, b) => (!min || b.expiry_date < min ? b.expiry_date : min), null)
    : null;
  return { totalStock, activeBatches, nearestExpiry };
}

export const medicineStorageAdapter = {
  isNative() {
    return isNative();
  },

  // ── Search & List ──

  async searchMedicines(query, { filter = 'all', page = 1, limit = 20 } = {}) {
    if (isNative()) {
      let countSql = '';
      let dataSql = '';
      const params = [];

      if (query && query.trim()) {
        const ftsQuery = query.trim().replace(/\s+/g, ' ').split(' ').map((w) => `${w}*`).join(' ');
        const baseWhere = 'm.is_active = 1 AND m.is_deleted = 0';
        const ftsJoin = 'JOIN medicines_fts ON medicines_fts.rowid = m.rowid';

        const filterWhere = this._getFilterWhere(filter);

        countSql = `SELECT COUNT(DISTINCT m.id) as count FROM medicines m ${ftsJoin} LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id AND mb.is_deleted = 0 AND mb.is_active = 1 WHERE ${baseWhere} AND medicines_fts MATCH ? ${filterWhere}`;
        params.push(ftsQuery);

        dataSql = `SELECT m.*, COALESCE(SUM(CASE WHEN mb.is_active = 1 THEN mb.stock_qty ELSE 0 END), 0) AS total_stock, COUNT(CASE WHEN mb.is_active = 1 THEN 1 END) AS active_batches, MIN(CASE WHEN mb.is_active = 1 AND mb.stock_qty > 0 THEN mb.expiry_date END) AS nearest_expiry FROM medicines m ${ftsJoin} LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id AND mb.is_deleted = 0 WHERE ${baseWhere} AND medicines_fts MATCH ? ${filterWhere} GROUP BY m.id ORDER BY m.name COLLATE NOCASE LIMIT ? OFFSET ?`;
        params.push(ftsQuery);
      } else {
        const baseWhere = 'm.is_active = 1 AND m.is_deleted = 0';
        const filterWhere = this._getFilterWhere(filter);

        countSql = `SELECT COUNT(DISTINCT m.id) as count FROM medicines m LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id AND mb.is_deleted = 0 AND mb.is_active = 1 WHERE ${baseWhere} ${filterWhere}`;

        dataSql = `SELECT m.*, COALESCE(SUM(CASE WHEN mb.is_active = 1 THEN mb.stock_qty ELSE 0 END), 0) AS total_stock, COUNT(CASE WHEN mb.is_active = 1 THEN 1 END) AS active_batches, MIN(CASE WHEN mb.is_active = 1 AND mb.stock_qty > 0 THEN mb.expiry_date END) AS nearest_expiry FROM medicines m LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id AND mb.is_deleted = 0 WHERE ${baseWhere} ${filterWhere} GROUP BY m.id ORDER BY m.name COLLATE NOCASE LIMIT ? OFFSET ?`;
      }

      const offset = (page - 1) * limit;
      const countParams = query && query.trim() ? [params[0]] : [];
      const countRows = await db.query(countSql, countParams);
      const totalCount = countRows[0]?.count || 0;

      const dataParams = [...(query && query.trim() ? [params[1]] : []), limit, offset];
      const medicines = await db.query(dataSql, dataParams);

      return { medicines, totalCount };
    }

    // Browser fallback
    const allMeds = (lsGet(LS_MEDICINES) || []).filter((m) => m.is_active && !m.is_deleted);
    const allBatches = lsGet(LS_BATCHES) || [];

    let filtered = allMeds.filter((m) => matchesSearch(m, query));
    filtered = this._applyBrowserFilter(filtered, allBatches, filter);

    // Sort by name
    filtered.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

    const totalCount = filtered.length;
    const offset = (page - 1) * limit;
    const paged = filtered.slice(offset, offset + limit);

    const medicines = paged.map((m) => {
      const info = computeStockInfo(m.id, allBatches);
      return { ...m, total_stock: info.totalStock, active_batches: info.activeBatches, nearest_expiry: info.nearestExpiry };
    });

    return { medicines, totalCount };
  },

  _getFilterWhere(filter) {
    switch (filter) {
      case 'low_stock':
        return 'HAVING total_stock <= COALESCE((SELECT sas.min_stock_qty FROM stock_alert_settings sas WHERE sas.medicine_id = m.id), 10)';
      case 'expiring':
        return "HAVING nearest_expiry IS NOT NULL AND julianday(nearest_expiry) - julianday('now') <= 90";
      case 'schedule_h':
        return "AND m.schedule_type = 'H'";
      case 'schedule_h1':
        return "AND m.schedule_type = 'H1'";
      case 'schedule_x':
        return "AND m.schedule_type = 'X'";
      case 'expired':
        return "HAVING nearest_expiry IS NOT NULL AND nearest_expiry < date('now')";
      case 'dead_stock':
        return "HAVING total_stock > 0 AND nearest_expiry IS NOT NULL AND nearest_expiry < date('now') AND active_batches = COUNT(CASE WHEN mb.is_active = 1 AND mb.stock_qty > 0 AND mb.expiry_date < date('now') THEN 1 END)";
      default:
        return '';
    }
  },

  _applyBrowserFilter(medicines, allBatches, filter) {
    switch (filter) {
      case 'low_stock':
        return medicines.filter((m) => {
          const info = computeStockInfo(m.id, allBatches);
          return info.totalStock <= 10;
        });
      case 'expiring': {
        const now = new Date();
        const cutoff = new Date();
        cutoff.setDate(now.getDate() + 90);
        return medicines.filter((m) => {
          const info = computeStockInfo(m.id, allBatches);
          return info.nearestExpiry && new Date(info.nearestExpiry) <= cutoff;
        });
      }
      case 'schedule_h':
        return medicines.filter((m) => m.schedule_type === 'H');
      case 'schedule_h1':
        return medicines.filter((m) => m.schedule_type === 'H1');
      case 'schedule_x':
        return medicines.filter((m) => m.schedule_type === 'X');
      case 'expired': {
        const now = new Date();
        return medicines.filter((m) => {
          const info = computeStockInfo(m.id, allBatches);
          return info.nearestExpiry && new Date(info.nearestExpiry) < now;
        });
      }
      case 'dead_stock': {
        const today = new Date();
        return medicines.filter((m) => {
          const medBatches = allBatches.filter(
            (b) => b.medicine_id === m.id && b.is_active && !b.is_deleted && b.stock_qty > 0
          );
          if (medBatches.length === 0) return false;
          return medBatches.every((b) => new Date(b.expiry_date) < today);
        });
      }
      default:
        return medicines;
    }
  },

  // ── Single Medicine ──

  async getMedicineById(id) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM medicines WHERE id = ? AND is_deleted = 0', [id]);
      return rows[0] || null;
    }
    const medicines = lsGet(LS_MEDICINES) || [];
    return medicines.find((m) => m.id === id && !m.is_deleted) || null;
  },

  async getMedicineWithStock(id) {
    if (isNative()) {
      const rows = await db.query(
        `SELECT m.*, COALESCE(SUM(CASE WHEN mb.is_active = 1 THEN mb.stock_qty ELSE 0 END), 0) AS total_stock, COUNT(CASE WHEN mb.is_active = 1 THEN 1 END) AS active_batches, MIN(CASE WHEN mb.is_active = 1 AND mb.stock_qty > 0 THEN mb.expiry_date END) AS nearest_expiry FROM medicines m LEFT JOIN medicine_batches mb ON m.id = mb.medicine_id AND mb.is_deleted = 0 WHERE m.id = ? AND m.is_deleted = 0 GROUP BY m.id`,
        [id]
      );
      return rows[0] || null;
    }
    const medicine = await this.getMedicineById(id);
    if (!medicine) return null;
    const allBatches = lsGet(LS_BATCHES) || [];
    const info = computeStockInfo(id, allBatches);
    return { ...medicine, total_stock: info.totalStock, active_batches: info.activeBatches, nearest_expiry: info.nearestExpiry };
  },

  // ── CRUD Medicine ──

  async createMedicine(data) {
    if (isNative()) {
      const fields = [
        'id', 'name', 'generic_name', 'manufacturer', 'composition',
        'hsn_code', 'gst_percent', 'schedule_type', 'category', 'unit',
        'pack_size', 'barcode', 'is_active', 'is_deleted', 'is_from_master_db',
        'created_at', 'updated_at', 'sync_status',
      ];
      const placeholders = fields.map(() => '?').join(', ');
      const values = fields.map((f) => data[f] ?? null);
      await db.run(`INSERT INTO medicines (${fields.join(', ')}) VALUES (${placeholders})`, values);
      return;
    }
    const medicines = lsGet(LS_MEDICINES) || [];
    medicines.push(data);
    lsSet(LS_MEDICINES, medicines);
  },

  async updateMedicine(id, fields) {
    if (isNative()) {
      const keys = Object.keys(fields);
      const setClause = keys.map((k) => `${k} = ?`).join(', ');
      const values = [...keys.map((k) => fields[k]), id];
      await db.run(`UPDATE medicines SET ${setClause} WHERE id = ?`, values);
      return;
    }
    const medicines = lsGet(LS_MEDICINES) || [];
    const idx = medicines.findIndex((m) => m.id === id);
    if (idx !== -1) {
      medicines[idx] = { ...medicines[idx], ...fields };
      lsSet(LS_MEDICINES, medicines);
    }
  },

  async deleteMedicine(id) {
    const now = new Date().toISOString();
    await this.updateMedicine(id, { is_deleted: 1, is_active: 0, updated_at: now });
    // Soft delete batches too
    if (isNative()) {
      await db.run(
        'UPDATE medicine_batches SET is_deleted = 1, is_active = 0, updated_at = ? WHERE medicine_id = ?',
        [now, id]
      );
    } else {
      const batches = lsGet(LS_BATCHES) || [];
      const updated = batches.map((b) =>
        b.medicine_id === id ? { ...b, is_deleted: 1, is_active: 0, updated_at: now } : b
      );
      lsSet(LS_BATCHES, updated);
    }
  },

  // ── Batch Operations ──

  async getBatchesByMedicine(medicineId) {
    if (isNative()) {
      return db.query(
        'SELECT * FROM medicine_batches WHERE medicine_id = ? AND is_deleted = 0 ORDER BY expiry_date ASC',
        [medicineId]
      );
    }
    const batches = lsGet(LS_BATCHES) || [];
    return batches
      .filter((b) => b.medicine_id === medicineId && !b.is_deleted)
      .sort((a, b) => (a.expiry_date || '').localeCompare(b.expiry_date || ''));
  },

  async getBatchById(id) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM medicine_batches WHERE id = ?', [id]);
      return rows[0] || null;
    }
    const batches = lsGet(LS_BATCHES) || [];
    return batches.find((b) => b.id === id) || null;
  },

  async createBatch(data) {
    if (isNative()) {
      const fields = [
        'id', 'medicine_id', 'batch_no', 'mfg_date', 'expiry_date',
        'mrp', 'purchase_rate', 'selling_rate', 'stock_qty', 'initial_qty',
        'is_active', 'is_deleted', 'created_at', 'updated_at', 'sync_status',
      ];
      const placeholders = fields.map(() => '?').join(', ');
      const values = fields.map((f) => data[f] ?? null);
      await db.run(`INSERT INTO medicine_batches (${fields.join(', ')}) VALUES (${placeholders})`, values);
      return;
    }
    const batches = lsGet(LS_BATCHES) || [];
    batches.push(data);
    lsSet(LS_BATCHES, batches);
  },

  async updateBatch(id, fields) {
    if (isNative()) {
      const keys = Object.keys(fields);
      const setClause = keys.map((k) => `${k} = ?`).join(', ');
      const values = [...keys.map((k) => fields[k]), id];
      await db.run(`UPDATE medicine_batches SET ${setClause} WHERE id = ?`, values);
      return;
    }
    const batches = lsGet(LS_BATCHES) || [];
    const idx = batches.findIndex((b) => b.id === id);
    if (idx !== -1) {
      batches[idx] = { ...batches[idx], ...fields };
      lsSet(LS_BATCHES, batches);
    }
  },

  async deleteBatch(id) {
    const now = new Date().toISOString();
    await this.updateBatch(id, { is_deleted: 1, is_active: 0, updated_at: now });
  },

  // ── Bulk Operations (for seeder) ──

  async bulkInsertMedicines(medicines) {
    if (isNative()) {
      const fields = [
        'id', 'name', 'generic_name', 'manufacturer', 'composition',
        'hsn_code', 'gst_percent', 'schedule_type', 'category', 'unit',
        'pack_size', 'is_active', 'is_deleted', 'is_from_master_db',
        'created_at', 'updated_at', 'sync_status',
      ];
      const statements = medicines.map((med) => ({
        statement: `INSERT OR IGNORE INTO medicines (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        values: fields.map((f) => med[f] ?? null),
      }));
      await db.executeTransaction(statements);
      return;
    }
    const existing = lsGet(LS_MEDICINES) || [];
    const existingIds = new Set(existing.map((m) => m.id));
    const fresh = medicines.filter((m) => !existingIds.has(m.id));
    lsSet(LS_MEDICINES, [...existing, ...fresh]);
  },

  async bulkInsertBatches(batches) {
    if (isNative()) {
      const fields = [
        'id', 'medicine_id', 'batch_no', 'mfg_date', 'expiry_date',
        'mrp', 'purchase_rate', 'selling_rate', 'stock_qty', 'initial_qty',
        'is_active', 'is_deleted', 'created_at', 'updated_at', 'sync_status',
      ];
      const statements = batches.map((b) => ({
        statement: `INSERT OR IGNORE INTO medicine_batches (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        values: fields.map((f) => b[f] ?? null),
      }));
      await db.executeTransaction(statements);
      return;
    }
    const existing = lsGet(LS_BATCHES) || [];
    lsSet(LS_BATCHES, [...existing, ...batches]);
  },

  async hasAnyMedicines() {
    if (isNative()) {
      const rows = await db.query('SELECT COUNT(*) as count FROM medicines WHERE is_deleted = 0 LIMIT 1');
      return (rows[0]?.count || 0) > 0;
    }
    const medicines = lsGet(LS_MEDICINES) || [];
    return medicines.some((m) => !m.is_deleted);
  },

  async getMedicineCount() {
    if (isNative()) {
      const rows = await db.query('SELECT COUNT(*) as count FROM medicines WHERE is_deleted = 0');
      return rows[0]?.count || 0;
    }
    const medicines = lsGet(LS_MEDICINES) || [];
    return medicines.filter((m) => !m.is_deleted).length;
  },

  async clearAllMedicineData() {
    if (isNative()) {
      await db.run('DELETE FROM medicine_batches');
      await db.run('DELETE FROM medicines');
      return;
    }
    localStorage.removeItem(LS_MEDICINES);
    localStorage.removeItem(LS_BATCHES);
  },
};
