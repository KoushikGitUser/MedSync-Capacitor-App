import { storageAdapter } from './storage-adapter';
import {
  hashPassword,
  verifyPassword,
  hashPIN,
  verifyPIN,
  encodeHashWithSalt,
  decodeHashWithSalt,
} from '@/utils/crypto';
import { generateUUID } from '@/utils/uuid';

const MAX_PASSWORD_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const MAX_PIN_ATTEMPTS = 3;
const PIN_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

const LOCKOUT_KEY = 'lockout_until';
const LOCKOUT_ATTEMPTS_KEY = 'lockout_password_attempts';
const REMEMBERED_USER_KEY = 'remembered_user_id';

let passwordAttempts = 0;
let pinAttempts = 0;
let lockoutUntil = null;

/**
 * Strip sensitive fields before returning a user object to the UI.
 */
function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return safe;
}

/**
 * Parse the stored password_hash field into salt and hash.
 * Storage format: "salt:hash"
 */
function parseStoredPassword(user) {
  const encoded = user.password_hash || '';
  return decodeHashWithSalt(encoded);
}

const authService = {
  // ── Login ──

  async loginWithPhone(phone, password) {
    // Check lockout
    const lockout = this.checkLockout();
    if (lockout.locked) {
      return {
        success: false,
        error: `Account locked. Try again in ${lockout.remainingMinutes} minutes.`,
      };
    }

    // Find user
    const user = await storageAdapter.findUserByPhone(phone);
    if (!user) {
      this.recordFailedAttempt('password');
      return { success: false, error: 'Invalid phone or password' };
    }

    // Verify password
    const { salt, hash } = parseStoredPassword(user);
    const valid = await verifyPassword(password, hash, salt);
    if (!valid) {
      this.recordFailedAttempt('password');
      const remaining = MAX_PASSWORD_ATTEMPTS - passwordAttempts;
      if (remaining <= 0) {
        return { success: false, error: 'Account locked for 15 minutes.' };
      }
      return {
        success: false,
        error: 'Invalid phone or password',
        attemptsRemaining: remaining,
      };
    }

    // Success
    this.resetAttempts('password');
    await storageAdapter.updateUser(user.id, {
      last_login_at: new Date().toISOString(),
    });

    const pharmacy = await storageAdapter.getPharmacy();

    return { success: true, user: sanitizeUser(user), pharmacy };
  },

  async loginWithPIN(userId, pin) {
    // Check PIN expiry
    const expired = await this.isPINExpired(userId);
    if (expired) {
      return {
        success: false,
        error: 'PIN expired. Please login with password.',
        expired: true,
        forcePassword: true,
      };
    }

    // Check PIN attempts
    if (pinAttempts >= MAX_PIN_ATTEMPTS) {
      return {
        success: false,
        error: 'Too many wrong PINs. Login with password.',
        forcePassword: true,
      };
    }

    // Retrieve stored PIN
    const pinHash = await storageAdapter.getSetting(`pin_hash_${userId}`);
    const pinSalt = await storageAdapter.getSetting(`pin_salt_${userId}`);
    if (!pinHash || !pinSalt) {
      return {
        success: false,
        error: 'PIN not set. Please login with password.',
        forcePassword: true,
      };
    }

    // Verify
    const valid = await verifyPIN(pin, pinHash, pinSalt);
    if (!valid) {
      pinAttempts++;
      const remaining = MAX_PIN_ATTEMPTS - pinAttempts;
      if (remaining <= 0) {
        return {
          success: false,
          error: 'Too many wrong PINs. Login with password.',
          forcePassword: true,
        };
      }
      return {
        success: false,
        error: `Wrong PIN. ${remaining} attempts remaining.`,
        attemptsRemaining: remaining,
      };
    }

    // Success
    pinAttempts = 0;
    const user = await storageAdapter.findUserById(userId);
    await storageAdapter.updateUser(userId, {
      last_login_at: new Date().toISOString(),
    });

    const pharmacy = await storageAdapter.getPharmacy();

    return { success: true, user: sanitizeUser(user), pharmacy };
  },

  // ── PIN Management ──

  async setupPIN(userId, pin) {
    const { hash, salt } = await hashPIN(pin);
    await storageAdapter.setSetting(`pin_hash_${userId}`, hash);
    await storageAdapter.setSetting(`pin_salt_${userId}`, salt);
    await storageAdapter.setSetting(`pin_set_at_${userId}`, new Date().toISOString());
  },

  async clearPIN(userId) {
    await storageAdapter.deleteSetting(`pin_hash_${userId}`);
    await storageAdapter.deleteSetting(`pin_salt_${userId}`);
    await storageAdapter.deleteSetting(`pin_set_at_${userId}`);
  },

  async hasPIN(userId) {
    const pinHash = await storageAdapter.getSetting(`pin_hash_${userId}`);
    return !!pinHash;
  },

  async isPINExpired(userId) {
    const pinSetAt = await storageAdapter.getSetting(`pin_set_at_${userId}`);
    if (!pinSetAt) return true;
    return Date.now() - new Date(pinSetAt).getTime() > PIN_EXPIRY_MS;
  },

  // ── Session ──

  async checkSession() {
    const userId = await storageAdapter.getSetting(REMEMBERED_USER_KEY);
    if (!userId) return null;

    const user = await storageAdapter.findUserById(userId);
    if (!user || !user.is_active) return null;

    const pharmacy = await storageAdapter.getPharmacy();
    return { user: sanitizeUser(user), pharmacy };
  },

  async rememberSession(userId) {
    await storageAdapter.setSetting(REMEMBERED_USER_KEY, userId);
  },

  async clearSession() {
    await storageAdapter.deleteSetting(REMEMBERED_USER_KEY);
  },

  // ── Lockout ──

  checkLockout() {
    // Restore from persisted state if needed
    if (!lockoutUntil) {
      const stored = this._getPersistedLockout();
      if (stored && new Date(stored).getTime() > Date.now()) {
        lockoutUntil = new Date(stored);
        // Also restore attempt count
        passwordAttempts = MAX_PASSWORD_ATTEMPTS;
      }
    }

    if (!lockoutUntil) return { locked: false, remainingMinutes: 0 };

    const remaining = lockoutUntil.getTime() - Date.now();
    if (remaining <= 0) {
      lockoutUntil = null;
      passwordAttempts = 0;
      this._clearPersistedLockout();
      return { locked: false, remainingMinutes: 0 };
    }

    return {
      locked: true,
      remainingMinutes: Math.ceil(remaining / 60000),
      until: lockoutUntil.toISOString(),
    };
  },

  recordFailedAttempt(type) {
    if (type === 'password') {
      passwordAttempts++;
      if (passwordAttempts >= MAX_PASSWORD_ATTEMPTS) {
        lockoutUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
        this._persistLockout(lockoutUntil.toISOString());
      }
    } else if (type === 'pin') {
      pinAttempts++;
    }
  },

  resetAttempts(type) {
    if (type === 'password') {
      passwordAttempts = 0;
      lockoutUntil = null;
      this._clearPersistedLockout();
    } else if (type === 'pin') {
      pinAttempts = 0;
    }
  },

  // Persist lockout to survive page refresh (sync access for simplicity)
  _persistLockout(until) {
    try {
      localStorage.setItem('medsync:' + LOCKOUT_KEY, until);
    } catch {
      // ignore
    }
  },

  _getPersistedLockout() {
    try {
      return localStorage.getItem('medsync:' + LOCKOUT_KEY);
    } catch {
      return null;
    }
  },

  _clearPersistedLockout() {
    try {
      localStorage.removeItem('medsync:' + LOCKOUT_KEY);
    } catch {
      // ignore
    }
  },

  // ── Onboarding ──

  async isOnboarded() {
    const pharmacy = await storageAdapter.getPharmacy();
    return !!pharmacy;
  },

  async completeOnboarding(pharmacyData, ownerData) {
    const pharmacyId = generateUUID();
    const userId = generateUUID();
    const now = new Date().toISOString();

    // Hash the password
    const { hash, salt } = await hashPassword(ownerData.password);
    const encodedPassword = encodeHashWithSalt(salt, hash);

    const pharmacy = {
      id: pharmacyId,
      name: pharmacyData.pharmacyName,
      owner_name: ownerData.name,
      drug_license_no: pharmacyData.drugLicenseNo || null,
      gstin: pharmacyData.gstin || null,
      phone: ownerData.phone,
      state: pharmacyData.state,
      state_code: pharmacyData.stateCode || null,
      city: pharmacyData.city || null,
      district: pharmacyData.district || null,
      address_line1: pharmacyData.address || null,
      pincode: pharmacyData.pincode || null,
      entity_type: pharmacyData.entityType || 'retailer',
      financial_year: '2025-2026',
      invoice_prefix: 'INV',
      invoice_counter: 0,
      created_at: now,
      updated_at: now,
    };

    const user = {
      id: userId,
      pharmacy_id: pharmacyId,
      name: ownerData.name,
      phone: ownerData.phone,
      email: null,
      password_hash: encodedPassword,
      role: 'owner',
      is_active: 1,
      last_login_at: now,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    await storageAdapter.createPharmacy(pharmacy);
    await storageAdapter.createUser(user);

    // Remember this user's session
    await this.rememberSession(userId);

    return { pharmacy, user: sanitizeUser(user) };
  },

  // ── User Management ──

  async createStaffUser(userData) {
    const userId = generateUUID();
    const now = new Date().toISOString();
    const pharmacy = await storageAdapter.getPharmacy();

    const { hash, salt } = await hashPassword(userData.password);
    const encodedPassword = encodeHashWithSalt(salt, hash);

    const user = {
      id: userId,
      pharmacy_id: pharmacy.id,
      name: userData.name,
      phone: userData.phone,
      email: userData.email || null,
      password_hash: encodedPassword,
      role: userData.role || 'pharmacist',
      is_active: 1,
      last_login_at: null,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };

    await storageAdapter.createUser(user);
    return sanitizeUser(user);
  },
};

export default authService;
