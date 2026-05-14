/**
 * Calculate GST split for a line item.
 * All amounts in paise (integer). No floating point.
 *
 * @param {number} taxableAmount - Amount in paise (after discount, before tax)
 * @param {number} gstPercent - GST rate (0, 5, 12, or 18)
 * @param {string} pharmacyState - State code of pharmacy
 * @param {string|null} customerState - State code of customer (null = walk-in, same state)
 * @returns {{ cgst: number, sgst: number, igst: number, totalTax: number }}
 */
export function calculateGST(taxableAmount, gstPercent, pharmacyState, customerState = null) {
  const isInterState = customerState && customerState !== pharmacyState;
  const totalTax = Math.round(taxableAmount * gstPercent / 100);

  if (isInterState) {
    return { cgst: 0, sgst: 0, igst: totalTax, totalTax };
  }

  // Intra-state: split equally into CGST and SGST
  // Floor for CGST, remainder for SGST to handle odd-paise rounding
  const half = Math.floor(totalTax / 2);
  return {
    cgst: half,
    sgst: totalTax - half,
    igst: 0,
    totalTax,
  };
}

/**
 * Calculate full line item amounts for billing/purchase.
 * All monetary values in paise.
 *
 * @param {number} sellingRate - Per-unit rate in paise
 * @param {number} qty - Quantity
 * @param {number} discountPercent - Discount percentage (0-100)
 * @param {number} gstPercent - GST rate (0, 5, 12, 18)
 * @param {string} pharmacyState - State code of pharmacy
 * @param {string|null} customerState - State code of customer
 * @returns {{ gross: number, discountAmount: number, taxableAmount: number, cgst: number, sgst: number, igst: number, totalTax: number, totalAmount: number }}
 */
export function calculateLineItem(
  sellingRate,
  qty,
  discountPercent,
  gstPercent,
  pharmacyState,
  customerState = null
) {
  const gross = sellingRate * qty;
  const discountAmount = Math.round(gross * discountPercent / 100);
  const taxableAmount = gross - discountAmount;
  const gst = calculateGST(taxableAmount, gstPercent, pharmacyState, customerState);
  const totalAmount = taxableAmount + gst.totalTax;

  return {
    gross,
    discountAmount,
    taxableAmount,
    ...gst,
    totalAmount,
  };
}
