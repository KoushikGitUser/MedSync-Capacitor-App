import { createHttpClient } from './http-client';
import { storageAdapter } from './storage-adapter';
import { Device } from '@capacitor/device';

const DEVICE_TOKEN_KEY = 'medsync_device_token';
const SUB_INFO_KEY = 'medsync_sub_info';
const BACKEND_URL = (import.meta.env.VITE_BACKEND_URL || '').replace(/\/$/, '');

const http = createHttpClient(BACKEND_URL);

/** Throw a typed error so App.jsx can switch on the code without string matching. */
function throwAccess(code, extra = {}) {
  const err = new Error(code);
  Object.assign(err, extra);
  throw err;
}

export const deviceRegistrationService = {
  getStoredToken() {
    return localStorage.getItem(DEVICE_TOKEN_KEY) || null;
  },

  clearToken() {
    localStorage.removeItem(DEVICE_TOKEN_KEY);
  },

  getSubInfo() {
    try {
      return JSON.parse(localStorage.getItem(SUB_INFO_KEY) || 'null');
    } catch { return null; }
  },

  async buildFingerprint() {
    try {
      const info = await Device.getInfo();
      const id = await Device.getId();
      return `${info.platform}|${info.model}|${id.identifier}`;
    } catch {
      return `web|browser|${navigator.userAgent.slice(0, 60)}`;
    }
  },

  async getDeviceLabel() {
    try {
      const info = await Device.getInfo();
      return `${info.manufacturer ?? ''} ${info.model}`.trim() || 'Unknown Device';
    } catch {
      return 'Web Browser';
    }
  },

  /**
   * Called on every app startup (after onboarding confirmed).
   *
   * If a token already exists → calls /check-access to validate subscription.
   * If no token → calls /register-device to register this device.
   *
   * Throws with a recognisable message on any blocking condition.
   */
  async register() {
    if (!BACKEND_URL) {
      console.info('[DeviceReg] VITE_BACKEND_URL not set — skipping');
      return { skipped: true };
    }

    const existing = this.getStoredToken();

    if (existing) {
      // Already registered — validate subscription + token on every boot
      return this._checkAccess(existing);
    }

    // ── New device: full registration ───────────────────────────────────────
    const pharmacy = await storageAdapter.getPharmacy();
    const pharmacyPhone = pharmacy?.phone;
    if (!pharmacyPhone) {
      console.warn('[DeviceReg] No pharmacy phone — skipping registration');
      return { skipped: true };
    }

    const fingerprint = await this.buildFingerprint();
    const deviceLabel = await this.getDeviceLabel();

    const result = await http.post('/register-device', {
      phone: pharmacyPhone,
      deviceFingerprint: fingerprint,
      deviceLabel,
    });

    this._handleAccessError(result);

    if (result?.error === 'DEVICE_LIMIT_EXCEEDED') {
      throwAccess('DEVICE_LIMIT_EXCEEDED', { activeDevices: result.activeDevices ?? [] });
    }

    if (!result?.token) {
      throw new Error('Device registration failed — no token returned');
    }

    localStorage.setItem(DEVICE_TOKEN_KEY, result.token);
    await this._installApiKey(result.apiKey);

    console.log('[DeviceReg] Device registered successfully');
    return { token: result.token };
  },

  /** Lightweight access check — called every boot when token already stored. */
  async _checkAccess(token) {
    http.setAuthToken(token);
    let result;
    try {
      result = await http.post('/check-access', {});
    } finally {
      http.setAuthToken(null);
    }

    if (result?.error === 'DEVICE_REVOKED') {
      // Token revoked by admin — clear it and attempt fresh registration
      this.clearToken();
      console.warn('[DeviceReg] Token revoked — re-registering');
      return this.register(); // one recursive call; won't loop (token is cleared)
    }

    this._handleAccessError(result);

    if (result?.ok) {
      localStorage.setItem(SUB_INFO_KEY, JSON.stringify({
        status: result.subStatus ?? null,
        endDate: result.subEndDate ?? null,
        daysUntilExpiry: result.daysUntilExpiry ?? null,
        checkedAt: Date.now(),
      }));
    }

    await this._installApiKey(result?.apiKey);
    return { ok: true };
  },

  /** Throws the right typed error for subscription / access errors. */
  _handleAccessError(result) {
    if (!result?.error) return;
    switch (result.error) {
      case 'SUBSCRIPTION_BLOCKED':   throwAccess('SUBSCRIPTION_BLOCKED'); break;
      case 'SUBSCRIPTION_EXPIRED':   throwAccess('SUBSCRIPTION_EXPIRED', { expiredAt: result.expiredAt }); break;
      case 'SUBSCRIPTION_REQUIRED':  throwAccess('SUBSCRIPTION_REQUIRED'); break;
      // DEVICE_LIMIT_EXCEEDED is handled separately in register()
    }
  },

  async _installApiKey(apiKey) {
    if (!apiKey) return;
    const { saveGeminiApiKey } = await import('@/hooks/useGeminiOcr');
    await saveGeminiApiKey(apiKey);
    console.log('[DeviceReg] AI key installed from pool');
  },

  /**
   * Replace an existing registered device with this one (self-service swap).
   */
  async swap(oldDeviceId) {
    const pharmacy = await storageAdapter.getPharmacy();
    const pharmacyPhone = pharmacy?.phone;
    if (!pharmacyPhone) throw new Error('No pharmacy phone found');

    const fingerprint = await this.buildFingerprint();
    const deviceLabel = await this.getDeviceLabel();

    const result = await http.post('/swap-device', {
      phone: pharmacyPhone,
      oldDeviceId,
      deviceFingerprint: fingerprint,
      deviceLabel,
    });

    if (!result?.token) throw new Error('Swap failed — no token returned');

    localStorage.setItem(DEVICE_TOKEN_KEY, result.token);
    await this._installApiKey(result.apiKey);

    return result;
  },

  /**
   * Fire-and-forget ping to increment scan count. Never blocks OCR.
   */
  pingScan() {
    const token = this.getStoredToken();
    if (!token || !BACKEND_URL) return;

    fetch(`${BACKEND_URL}/scan-ping`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ts: Date.now() }),
    }).catch(() => {});
  },
};
