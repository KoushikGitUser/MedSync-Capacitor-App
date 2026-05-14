import { db } from './db';

function isNative() { return db.isReady(); }
const LS_SCHEMES = 'medsync:schemes';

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

export const schemeStorageAdapter = {
  async getAllSchemes({ activeOnly = true } = {}) {
    if (isNative()) {
      const where = activeOnly ? 'is_active = 1' : '1=1';
      return db.query(`SELECT * FROM schemes WHERE ${where} ORDER BY name COLLATE NOCASE`);
    }
    const all = lsGet(LS_SCHEMES) || [];
    return activeOnly ? all.filter((s) => s.is_active) : all;
  },

  async getSchemeById(id) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM schemes WHERE id = ?', [id]);
      return rows[0] || null;
    }
    const all = lsGet(LS_SCHEMES) || [];
    return all.find((s) => s.id === id) || null;
  },

  async saveScheme(scheme) {
    if (isNative()) {
      const fields = [
        'id', 'name', 'type', 'scope', 'medicine_id', 'manufacturer',
        'category', 'party_category', 'min_qty', 'free_qty',
        'discount_percent', 'valid_from', 'valid_to', 'is_active',
        'created_at', 'updated_at', 'sync_status',
      ];
      await db.run(
        `INSERT OR REPLACE INTO schemes (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => scheme[f] ?? null)
      );
      return;
    }
    const all = lsGet(LS_SCHEMES) || [];
    const idx = all.findIndex((s) => s.id === scheme.id);
    if (idx !== -1) all[idx] = scheme;
    else all.push(scheme);
    lsSet(LS_SCHEMES, all);
  },

  async deleteScheme(id) {
    if (isNative()) {
      await db.run('UPDATE schemes SET is_active = 0, updated_at = ? WHERE id = ?', [new Date().toISOString(), id]);
      return;
    }
    const all = lsGet(LS_SCHEMES) || [];
    const idx = all.findIndex((s) => s.id === id);
    if (idx !== -1) { all[idx].is_active = 0; lsSet(LS_SCHEMES, all); }
  },

  /**
   * Find active schemes that apply to a medicine on a given date.
   * Matches by: medicine_id (exact), manufacturer, category, party_category.
   */
  async findActiveSchemes({ medicineId, manufacturer, category, partyCategory, date }) {
    const today = date || new Date().toISOString().slice(0, 10);

    if (isNative()) {
      const params = [today, today];
      let extraWhere = '';

      // Build a set of OR conditions for scope matching
      const orParts = [];
      if (medicineId) { orParts.push('(scope = ? AND medicine_id = ?)'); params.push('medicine', medicineId); }
      if (manufacturer) { orParts.push('(scope = ? AND manufacturer = ?)'); params.push('manufacturer', manufacturer); }
      if (category) { orParts.push('(scope = ? AND category = ?)'); params.push('category', category); }
      orParts.push("scope = 'all'");

      extraWhere = ` AND (${orParts.join(' OR ')})`;

      if (partyCategory) {
        extraWhere += ' AND (party_category IS NULL OR party_category = ?)';
        params.push(partyCategory);
      }

      return db.query(
        `SELECT * FROM schemes WHERE is_active = 1 AND valid_from <= ? AND valid_to >= ? ${extraWhere} ORDER BY type`,
        params
      );
    }

    const all = lsGet(LS_SCHEMES) || [];
    return all.filter((s) => {
      if (!s.is_active) return false;
      if (s.valid_from > today || s.valid_to < today) return false;
      if (partyCategory && s.party_category && s.party_category !== partyCategory) return false;
      if (s.scope === 'medicine' && s.medicine_id !== medicineId) return false;
      if (s.scope === 'manufacturer' && s.manufacturer !== manufacturer) return false;
      if (s.scope === 'category' && s.category !== category) return false;
      return true;
    });
  },
};
