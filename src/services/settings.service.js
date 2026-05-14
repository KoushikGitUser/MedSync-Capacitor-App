import { storageAdapter } from './storage-adapter';
import { hashPassword, encodeHashWithSalt } from '@/utils/crypto';
import { generateUUID } from '@/utils/uuid';
import i18n from '@/i18n/index';
import useSettingsStore from '@/stores/settingsStore';

// All known localStorage key prefixes for backup
const MEDSYNC_PREFIX = 'medsync:';

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

export const settingsService = {
  // ── Pharmacy Info ───────────────────────────────────────────────────

  async getPharmacyInfo() {
    return storageAdapter.getPharmacy();
  },

  async updatePharmacyInfo(id, fields) {
    const now = new Date().toISOString();
    await storageAdapter.updatePharmacy(id, { ...fields, updated_at: now });
    return storageAdapter.getPharmacy();
  },

  // ── Language ─────────────────────────────────────────────────────────

  async setLanguage(lang) {
    await storageAdapter.setSetting('language', lang);
    await i18n.changeLanguage(lang);
    useSettingsStore.getState().setLanguage(lang);
  },

  async getLanguage() {
    const saved = await storageAdapter.getSetting('language');
    return saved || 'en';
  },

  // ── Backup (Browser mode) ─────────────────────────────────────────────

  _getAllMedsyncKeys() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(MEDSYNC_PREFIX)) {
        keys.push(key);
      }
    }
    return keys;
  },

  async createBackup() {
    const keys = this._getAllMedsyncKeys();
    const data = {};
    let recordsCount = 0;

    for (const key of keys) {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        data[key] = raw;
        try {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) recordsCount += parsed.length;
          else recordsCount += 1;
        } catch {
          recordsCount += 1;
        }
      }
    }

    const backup = {
      version: '1.0',
      appName: 'MedSync Pro',
      createdAt: new Date().toISOString(),
      keys: data,
    };

    const jsonStr = JSON.stringify(backup, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const filename = `medsync-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const fileSizeBytes = blob.size;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    await this._recordBackupHistory({
      id: generateUUID(),
      backup_type: 'manual',
      file_path: filename,
      file_size_bytes: fileSizeBytes,
      records_count: recordsCount,
      created_at: new Date().toISOString(),
      status: 'completed',
    });

    return { success: true, filename, recordsCount, fileSizeBytes };
  },

  async getBackupHistory() {
    const raw = await storageAdapter.getSetting('backup_history');
    if (!raw) return [];
    try {
      const history = JSON.parse(raw);
      return history.sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch {
      return [];
    }
  },

  async _recordBackupHistory(entry) {
    const history = await this.getBackupHistory();
    history.unshift(entry);
    // Keep only the last 20 backups in history
    const trimmed = history.slice(0, 20);
    await storageAdapter.setSetting('backup_history', JSON.stringify(trimmed));
  },

  async restoreFromBackup(jsonString) {
    const backup = JSON.parse(jsonString);
    if (!backup.version || !backup.keys) {
      throw new Error('Invalid backup file format');
    }

    let restoredKeys = 0;
    let recordsCount = 0;
    for (const [key, value] of Object.entries(backup.keys)) {
      if (!key.startsWith(MEDSYNC_PREFIX)) continue;
      localStorage.setItem(key, value);
      restoredKeys++;
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) recordsCount += parsed.length;
        else recordsCount += 1;
      } catch {
        recordsCount += 1;
      }
    }

    return { success: true, restoredKeys, recordsCount };
  },

  // ── User Management ────────────────────────────────────────────────────

  async getStaffUsers(pharmacyId) {
    const users = await storageAdapter.getUsersByPharmacy(pharmacyId);
    return users.map(sanitizeUser);
  },

  async updateStaffUser(userId, fields) {
    const now = new Date().toISOString();
    await storageAdapter.updateUser(userId, { ...fields, updated_at: now });
  },

  async deactivateUser(userId) {
    const now = new Date().toISOString();
    await storageAdapter.updateUser(userId, { is_active: 0, updated_at: now });
  },

  async updateStaffPassword(userId, newPassword) {
    const { hash, salt } = await hashPassword(newPassword);
    const encodedPassword = encodeHashWithSalt(salt, hash);
    const now = new Date().toISOString();
    await storageAdapter.updateUser(userId, {
      password_hash: encodedPassword,
      updated_at: now,
    });
  },
};
