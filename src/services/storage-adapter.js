import { db } from './db';

function isNative() { return db.isReady(); }

const LS_USERS = 'medsync:users';
const LS_PHARMACY = 'medsync:pharmacy';
const LS_SETTINGS_PREFIX = 'medsync:settings:';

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

export const storageAdapter = {
  isNative() {
    return isNative();
  },

  // ── User Operations ──

  async findUserByPhone(phone) {
    if (isNative()) {
      const rows = await db.query(
        'SELECT * FROM users WHERE phone = ? AND is_active = 1 LIMIT 1',
        [phone]
      );
      return rows[0] || null;
    }
    const users = lsGet(LS_USERS) || [];
    return users.find((u) => u.phone === phone && u.is_active) || null;
  },

  async findUserById(id) {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
      return rows[0] || null;
    }
    const users = lsGet(LS_USERS) || [];
    return users.find((u) => u.id === id) || null;
  },

  async createUser(userData) {
    if (isNative()) {
      const fields = [
        'id', 'pharmacy_id', 'name', 'phone', 'email', 'password_hash',
        'role', 'is_active', 'last_login_at', 'created_at', 'updated_at', 'sync_status',
      ];
      const placeholders = fields.map(() => '?').join(', ');
      const values = fields.map((f) => userData[f] ?? null);
      await db.run(
        `INSERT INTO users (${fields.join(', ')}) VALUES (${placeholders})`,
        values
      );
      return;
    }
    const users = lsGet(LS_USERS) || [];
    users.push(userData);
    lsSet(LS_USERS, users);
  },

  async updateUser(id, fields) {
    if (isNative()) {
      const keys = Object.keys(fields);
      const setClause = keys.map((k) => `${k} = ?`).join(', ');
      const values = [...keys.map((k) => fields[k]), id];
      await db.run(`UPDATE users SET ${setClause} WHERE id = ?`, values);
      return;
    }
    const users = lsGet(LS_USERS) || [];
    const idx = users.findIndex((u) => u.id === id);
    if (idx !== -1) {
      users[idx] = { ...users[idx], ...fields };
      lsSet(LS_USERS, users);
    }
  },

  async getUsersByPharmacy(pharmacyId) {
    if (isNative()) {
      return db.query('SELECT * FROM users WHERE pharmacy_id = ? AND is_active = 1', [pharmacyId]);
    }
    const users = lsGet(LS_USERS) || [];
    return users.filter((u) => u.pharmacy_id === pharmacyId && u.is_active);
  },

  // ── Pharmacy Operations ──

  async getPharmacy() {
    if (isNative()) {
      const rows = await db.query('SELECT * FROM pharmacy LIMIT 1');
      return rows[0] || null;
    }
    return lsGet(LS_PHARMACY);
  },

  async createPharmacy(data) {
    if (isNative()) {
      const fields = Object.keys(data).filter((k) => data[k] !== undefined);
      const placeholders = fields.map(() => '?').join(', ');
      const values = fields.map((f) => data[f]);
      await db.run(
        `INSERT INTO pharmacy (${fields.join(', ')}) VALUES (${placeholders})`,
        values
      );
      return;
    }
    lsSet(LS_PHARMACY, data);
  },

  async updatePharmacy(id, fields) {
    if (isNative()) {
      const keys = Object.keys(fields);
      const setClause = keys.map((k) => `${k} = ?`).join(', ');
      const values = [...keys.map((k) => fields[k]), id];
      await db.run(`UPDATE pharmacy SET ${setClause} WHERE id = ?`, values);
      return;
    }
    const pharmacy = lsGet(LS_PHARMACY);
    if (pharmacy && pharmacy.id === id) {
      lsSet(LS_PHARMACY, { ...pharmacy, ...fields });
    }
  },

  // ── Settings Operations (key-value) ──

  async getSetting(key) {
    if (isNative()) {
      const rows = await db.query('SELECT value FROM app_settings WHERE key = ?', [key]);
      return rows[0]?.value ?? null;
    }
    const raw = localStorage.getItem(LS_SETTINGS_PREFIX + key);
    return raw;
  },

  async setSetting(key, value) {
    if (isNative()) {
      const now = new Date().toISOString();
      await db.run(
        `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        [key, value, now]
      );
      return;
    }
    if (value === null) {
      localStorage.removeItem(LS_SETTINGS_PREFIX + key);
    } else {
      localStorage.setItem(LS_SETTINGS_PREFIX + key, value);
    }
  },

  async deleteSetting(key) {
    if (isNative()) {
      await db.run('DELETE FROM app_settings WHERE key = ?', [key]);
      return;
    }
    localStorage.removeItem(LS_SETTINGS_PREFIX + key);
  },
};
