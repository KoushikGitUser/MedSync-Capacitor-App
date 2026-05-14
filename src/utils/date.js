import { format, parseISO, differenceInDays, addMinutes } from 'date-fns';

const IST_OFFSET_MINUTES = 330; // UTC+5:30

/**
 * Parse an ISO 8601 string and convert to IST Date object.
 * @param {string} isoString
 * @returns {Date}
 */
export function toIST(isoString) {
  const date = parseISO(isoString);
  return addMinutes(date, IST_OFFSET_MINUTES);
}

/**
 * Format an ISO date string as DD-MM-YYYY in IST.
 * @param {string} isoString
 * @returns {string}
 */
export function formatDate(isoString) {
  if (!isoString) return '';
  const ist = toIST(isoString);
  return format(ist, 'dd-MM-yyyy');
}

/**
 * Format an ISO date string as DD-MM-YYYY HH:mm in IST.
 * @param {string} isoString
 * @returns {string}
 */
export function formatDateTime(isoString) {
  if (!isoString) return '';
  const ist = toIST(isoString);
  return format(ist, 'dd-MM-yyyy HH:mm');
}

/**
 * Format an ISO date string as MM/YY for thermal receipt expiry display.
 * @param {string} isoString
 * @returns {string}
 */
export function formatExpiry(isoString) {
  if (!isoString) return '';
  const date = parseISO(isoString);
  return format(date, 'MM/yy');
}

/**
 * Get the current time as an ISO 8601 UTC string.
 * @returns {string}
 */
export function nowISO() {
  return new Date().toISOString();
}

/**
 * Calculate the number of days until a given expiry date from today.
 * @param {string} expiryDateString - ISO date string
 * @returns {number} Positive = days remaining, negative = days past expiry
 */
export function daysUntilExpiry(expiryDateString) {
  if (!expiryDateString) return 0;
  const expiry = parseISO(expiryDateString);
  return differenceInDays(expiry, new Date());
}

/**
 * Get yesterday's date as a YYYY-MM-DD string.
 * @returns {string}
 */
export function yesterdayISO() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}
