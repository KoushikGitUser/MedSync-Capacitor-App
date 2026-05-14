/**
 * Validate an Indian mobile phone number (10 digits, starts with 6-9).
 * @param {string} phone
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validatePhone(phone) {
  if (!phone) return { valid: false, error: 'Phone number is required' };
  const cleaned = phone.replace(/\s+/g, '');
  if (!/^[6-9]\d{9}$/.test(cleaned)) {
    return { valid: false, error: 'Enter a valid 10-digit mobile number' };
  }
  return { valid: true, error: null };
}

/**
 * Validate a 15-character GSTIN.
 * Format: 2-digit state code + 10-char PAN + 1 entity + Z + 1 check
 * @param {string} gstin
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateGSTIN(gstin) {
  if (!gstin) return { valid: true, error: null }; // GSTIN is optional
  const cleaned = gstin.replace(/\s+/g, '').toUpperCase();
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(cleaned)) {
    return { valid: false, error: 'Enter a valid 15-character GSTIN' };
  }
  return { valid: true, error: null };
}

/**
 * Validate a drug license number (non-empty, minimum 5 characters).
 * Format varies by state, so we just check minimum length.
 * @param {string} license
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateDrugLicense(license) {
  if (!license) return { valid: false, error: 'Drug license number is required' };
  if (license.trim().length < 5) {
    return { valid: false, error: 'Drug license number must be at least 5 characters' };
  }
  return { valid: true, error: null };
}

/**
 * Validate a 6-digit Indian PIN code (starts with 1-9).
 * @param {string} pincode
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validatePIN(pincode) {
  if (!pincode) return { valid: true, error: null }; // PIN is optional
  if (!/^[1-9]\d{5}$/.test(pincode)) {
    return { valid: false, error: 'Enter a valid 6-digit PIN code' };
  }
  return { valid: true, error: null };
}

/**
 * Validate that a required field is non-empty.
 * @param {string} value
 * @param {string} fieldName
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateRequired(value, fieldName) {
  if (!value || !value.toString().trim()) {
    return { valid: false, error: `${fieldName} is required` };
  }
  return { valid: true, error: null };
}

/**
 * Validate an email address (optional field).
 * @param {string} email
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateEmail(email) {
  if (!email) return { valid: true, error: null }; // email is optional
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, error: 'Enter a valid email address' };
  }
  return { valid: true, error: null };
}

/**
 * Validate a password (minimum 6 characters).
 * @param {string} password
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validatePassword(password) {
  if (!password) return { valid: false, error: 'Password is required' };
  if (password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters' };
  }
  if (password.length > 50) {
    return { valid: false, error: 'Password must be under 50 characters' };
  }
  return { valid: true, error: null };
}

/**
 * Validate a 4-digit app PIN (for quick login).
 * Named validateAppPIN to avoid conflict with validatePIN (6-digit postal pincode).
 * @param {string} pin
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateAppPIN(pin) {
  if (!pin) return { valid: false, error: 'PIN is required' };
  if (!/^\d{4}$/.test(pin)) {
    return { valid: false, error: 'PIN must be exactly 4 digits' };
  }
  return { valid: true, error: null };
}

/**
 * Validate a medicine name (required, min 2 chars).
 * @param {string} name
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateMedicineName(name) {
  if (!name || !name.trim()) return { valid: false, error: 'Medicine name is required' };
  if (name.trim().length < 2) return { valid: false, error: 'Name must be at least 2 characters' };
  return { valid: true, error: null };
}

/**
 * Validate a batch number (required, min 2 chars).
 * @param {string} batchNo
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateBatchNumber(batchNo) {
  if (!batchNo || !batchNo.trim()) return { valid: false, error: 'Batch number is required' };
  if (batchNo.trim().length < 2) return { valid: false, error: 'Batch number must be at least 2 characters' };
  return { valid: true, error: null };
}

/**
 * Validate an expiry date (required, must be a valid future date).
 * @param {string} dateStr - YYYY-MM-DD format
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateExpiryDate(dateStr) {
  if (!dateStr) return { valid: false, error: 'Expiry date is required' };
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return { valid: false, error: 'Enter a valid date' };
  if (date <= new Date()) return { valid: false, error: 'Expiry date must be in the future' };
  return { valid: true, error: null };
}

/**
 * Validate a price in paise (must be > 0).
 * @param {number} paise
 * @param {string} fieldName
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validatePrice(paise, fieldName) {
  if (paise === undefined || paise === null || paise <= 0) {
    return { valid: false, error: `${fieldName} must be greater than 0` };
  }
  return { valid: true, error: null };
}

/**
 * Validate a quantity (must be integer >= 0).
 * @param {number} qty
 * @returns {{ valid: boolean, error: string | null }}
 */
export function validateQuantity(qty) {
  if (qty === undefined || qty === null || qty < 0 || !Number.isInteger(qty)) {
    return { valid: false, error: 'Quantity must be 0 or more' };
  }
  return { valid: true, error: null };
}
