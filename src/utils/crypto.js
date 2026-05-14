/**
 * Cryptographic utilities for password and PIN hashing.
 * Uses Web Crypto API (SHA-256 + random salt) — zero npm dependencies.
 * Works in both browser and Capacitor WebView.
 */

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
  }
  return bytes;
}

/**
 * Generate a random 16-byte hex salt.
 */
export function generateSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return toHex(bytes);
}

/**
 * Hash a value (password or PIN) with SHA-256 and a salt.
 * @param {string} value - The plaintext to hash
 * @param {string} [salt] - Hex salt (generated if not provided)
 * @returns {Promise<{ hash: string, salt: string }>}
 */
async function hashValue(value, salt) {
  const useSalt = salt || generateSalt();
  const encoder = new TextEncoder();
  const data = encoder.encode(useSalt + value);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return { hash: toHex(hashBuffer), salt: useSalt };
}

/**
 * Verify a value against a stored hash and salt.
 * @param {string} value - The plaintext to verify
 * @param {string} storedHash - The stored hex hash
 * @param {string} salt - The stored hex salt
 * @returns {Promise<boolean>}
 */
async function verifyValue(value, storedHash, salt) {
  const { hash } = await hashValue(value, salt);
  return hash === storedHash;
}

/**
 * Hash a password.
 * @param {string} password
 * @param {string} [salt]
 * @returns {Promise<{ hash: string, salt: string }>}
 */
export async function hashPassword(password, salt) {
  return hashValue(password, salt);
}

/**
 * Verify a password against stored hash and salt.
 * @param {string} password
 * @param {string} storedHash
 * @param {string} salt
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(password, storedHash, salt) {
  return verifyValue(password, storedHash, salt);
}

/**
 * Hash a 4-digit PIN.
 * @param {string} pin
 * @param {string} [salt]
 * @returns {Promise<{ hash: string, salt: string }>}
 */
export async function hashPIN(pin, salt) {
  return hashValue(pin, salt);
}

/**
 * Verify a PIN against stored hash and salt.
 * @param {string} pin
 * @param {string} storedHash
 * @param {string} salt
 * @returns {Promise<boolean>}
 */
export async function verifyPIN(pin, storedHash, salt) {
  return verifyValue(pin, storedHash, salt);
}

/**
 * Encode hash and salt into a single string for storage in password_hash column.
 * Format: "salt:hash"
 * @param {string} salt
 * @param {string} hash
 * @returns {string}
 */
export function encodeHashWithSalt(salt, hash) {
  return `${salt}:${hash}`;
}

/**
 * Decode a stored "salt:hash" string.
 * @param {string} encoded
 * @returns {{ salt: string, hash: string }}
 */
export function decodeHashWithSalt(encoded) {
  const colonIndex = encoded.indexOf(':');
  if (colonIndex === -1) {
    return { salt: '', hash: encoded };
  }
  return {
    salt: encoded.substring(0, colonIndex),
    hash: encoded.substring(colonIndex + 1),
  };
}
