import { db } from './db';

function isNative() { return db.isReady(); }
const LS_SALESMEN = 'medsync:salesmen';
const LS_BEATS = 'medsync:beats';

function lsGet(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
function lsSet(key, value) { localStorage.setItem(key, JSON.stringify(value)); }

export const salesmanStorageAdapter = {
  // ── Salesmen ──

  async getAllSalesmen({ activeOnly = true } = {}) {
    if (isNative()) {
      const where = activeOnly ? 'is_active = 1' : '1=1';
      return db.query(`SELECT * FROM salesmen WHERE ${where} ORDER BY name COLLATE NOCASE`);
    }
    const all = lsGet(LS_SALESMEN) || [];
    return activeOnly ? all.filter((s) => s.is_active) : all;
  },

  async getSalesmanById(id) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM salesmen WHERE id = ?', [id]);
      return rows[0] || null;
    }
    return (lsGet(LS_SALESMEN) || []).find((s) => s.id === id) || null;
  },

  async saveSalesman(salesman) {
    if (isNative()) {
      const fields = ['id', 'name', 'phone', 'email', 'target_amount', 'is_active', 'created_at', 'updated_at', 'sync_status'];
      await db.run(
        `INSERT OR REPLACE INTO salesmen (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => salesman[f] ?? null)
      );
      return;
    }
    const all = lsGet(LS_SALESMEN) || [];
    const idx = all.findIndex((s) => s.id === salesman.id);
    if (idx !== -1) all[idx] = salesman; else all.push(salesman);
    lsSet(LS_SALESMEN, all);
  },

  async deleteSalesman(id) {
    if (isNative()) {
      await db.run('UPDATE salesmen SET is_active = 0, updated_at = ? WHERE id = ?', [new Date().toISOString(), id]);
      return;
    }
    const all = lsGet(LS_SALESMEN) || [];
    const idx = all.findIndex((s) => s.id === id);
    if (idx !== -1) { all[idx].is_active = 0; lsSet(LS_SALESMEN, all); }
  },

  // ── Beats ──

  async getAllBeats({ salesmanId } = {}) {
    if (isNative()) {
      const where = salesmanId ? 'b.salesman_id = ? AND b.is_active = 1' : 'b.is_active = 1';
      const params = salesmanId ? [salesmanId] : [];
      return db.query(
        `SELECT b.*, s.name as salesman_name FROM beats b LEFT JOIN salesmen s ON b.salesman_id = s.id WHERE ${where} ORDER BY b.day_of_week, b.name`,
        params
      );
    }
    const all = lsGet(LS_BEATS) || [];
    const salesmen = lsGet(LS_SALESMEN) || [];
    const sMap = Object.fromEntries(salesmen.map((s) => [s.id, s]));
    const filtered = salesmanId ? all.filter((b) => b.salesman_id === salesmanId && b.is_active) : all.filter((b) => b.is_active);
    return filtered.map((b) => ({ ...b, salesman_name: sMap[b.salesman_id]?.name || '' }));
  },

  async saveBeat(beat) {
    if (isNative()) {
      const fields = ['id', 'name', 'salesman_id', 'day_of_week', 'area', 'is_active', 'created_at', 'updated_at', 'sync_status'];
      await db.run(
        `INSERT OR REPLACE INTO beats (${fields.join(', ')}) VALUES (${fields.map(() => '?').join(', ')})`,
        fields.map((f) => beat[f] ?? null)
      );
      return;
    }
    const all = lsGet(LS_BEATS) || [];
    const idx = all.findIndex((b) => b.id === beat.id);
    if (idx !== -1) all[idx] = beat; else all.push(beat);
    lsSet(LS_BEATS, all);
  },

  async deleteBeat(id) {
    if (isNative()) {
      await db.run('UPDATE beats SET is_active = 0, updated_at = ? WHERE id = ?', [new Date().toISOString(), id]);
      return;
    }
    const all = lsGet(LS_BEATS) || [];
    const idx = all.findIndex((b) => b.id === id);
    if (idx !== -1) { all[idx].is_active = 0; lsSet(LS_BEATS, all); }
  },
};
