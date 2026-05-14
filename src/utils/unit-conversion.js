/**
 * Unit conversion utilities for strip/pack → piece conversion.
 *
 * Principle: all stock (medicine_batches.stock_qty) and retail rates
 * are ALWAYS stored in individual units (pieces/tablets).
 * Wholesalers enter in their natural unit (strips) — we convert at the boundary.
 */

/**
 * Convert user-entered qty/rate to piece equivalents.
 * @param {number} inputQty - Qty in user's unit (e.g., 10 strips)
 * @param {number} inputRate - Rate in paise per user's unit (e.g., 15000 paise/strip)
 * @param {number} packSize - Units per pack (e.g., 15 tablets per strip)
 * @param {string} unit - 'strip' | 'bottle' | 'piece' etc.
 * @returns {{ pieceQty: number, pieceRate: number, needsConversion: boolean }}
 */
export function toPieces(inputQty, inputRate, packSize, unit) {
  const needsConversion = packSize > 1 && unit !== 'piece';
  if (!needsConversion) {
    return { pieceQty: inputQty, pieceRate: inputRate, needsConversion: false };
  }
  return {
    pieceQty: inputQty * packSize,
    pieceRate: Math.round(inputRate / packSize),
    needsConversion: true,
  };
}

/**
 * Convert piece qty back to display unit for showing on invoices/UI.
 */
export function fromPieces(pieceQty, packSize, unit) {
  if (!packSize || packSize <= 1 || unit === 'piece') {
    return { displayQty: pieceQty, displayUnit: 'pcs' };
  }
  return {
    displayQty: pieceQty / packSize,
    displayUnit: unit || 'strip',
  };
}

/**
 * Get the effective pack_size for a medicine, defaulting to 1.
 */
export function safePackSize(medicine) {
  const ps = medicine?.pack_size || medicine?.packSize;
  return (ps && ps > 0) ? ps : 1;
}
