/**
 * Convert paise (integer) to rupees (number).
 * @param {number} paise
 * @returns {number}
 */
export function paiseToRupee(paise) {
  return paise / 100;
}

/**
 * Convert rupees (number) to paise (integer).
 * @param {number} rupees
 * @returns {number}
 */
export function rupeeToPaise(rupees) {
  return Math.round(rupees * 100);
}

/**
 * Format paise as Indian currency string: "₹1,23,456.00"
 * Uses the Indian grouping system (last 3, then groups of 2).
 * @param {number} paise
 * @returns {string}
 */
export function formatCurrency(paise) {
  const rupees = paise / 100;
  const formatted = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `₹${formatted}`;
}

/**
 * Round paise to the nearest whole rupee (nearest 100 paise).
 * Returns the rounded amount and the round-off difference.
 * @param {number} paise
 * @returns {{ rounded: number, roundOff: number }}
 */
export function roundToNearestRupee(paise) {
  const rounded = Math.round(paise / 100) * 100;
  return {
    rounded,
    roundOff: rounded - paise,
  };
}
