/**
 * Strip HTML tags from a user-supplied string to prevent accidental injection
 * into rendered content. Parameterized SQL queries already prevent SQL injection —
 * this only handles text displayed in the UI.
 *
 * @param {*} input
 * @returns {string|*} Sanitized string, or original value if not a string
 */
export function sanitizeText(input) {
  if (typeof input !== 'string') return input;
  return input.replace(/[<>]/g, '').trim();
}

/**
 * Sanitize a plain object's string fields in-place.
 * Only processes string values; leaves numbers, booleans, null unchanged.
 *
 * @param {object} obj
 * @param {string[]} fields - Field names to sanitize
 * @returns {object} The same object with sanitized fields
 */
export function sanitizeFields(obj, fields) {
  for (const field of fields) {
    if (obj[field] !== null && obj[field] !== undefined) {
      obj[field] = sanitizeText(obj[field]);
    }
  }
  return obj;
}
