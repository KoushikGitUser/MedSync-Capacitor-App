import { paiseToRupee } from './money';
import { formatDate, formatDateTime, formatExpiry } from './date';

function centerText(text, width) {
  const len = text.length;
  if (len >= width) return text.slice(0, width);
  const pad = Math.floor((width - len) / 2);
  return ' '.repeat(pad) + text;
}

function leftRight(left, right, width) {
  const rightStr = String(right);
  const leftWidth = width - rightStr.length;
  if (leftWidth < 1) return (left + rightStr).slice(0, width);
  const truncLeft = left.length > leftWidth
    ? left.slice(0, leftWidth)
    : left.padEnd(leftWidth);
  return truncLeft + rightStr;
}

function separator(char, width) {
  return char.repeat(width);
}

function truncate(text, maxLen) {
  if (!text) return '';
  const str = String(text);
  return str.length > maxLen ? str.slice(0, maxLen - 1) + '~' : str;
}

function fmtRs(paise) {
  return `Rs.${paiseToRupee(paise).toFixed(2)}`;
}

function formatHsnSummary(items, width) {
  const groups = {};
  for (const item of items) {
    const hsn = item.hsn_code || 'N/A';
    if (!groups[hsn]) {
      groups[hsn] = { taxable: 0, cgst: 0, sgst: 0 };
    }
    const taxable =
      (item.total_amount || 0) -
      (item.cgst_amount || 0) -
      (item.sgst_amount || 0) -
      (item.igst_amount || 0);
    groups[hsn].taxable += taxable;
    groups[hsn].cgst += item.cgst_amount || 0;
    groups[hsn].sgst += item.sgst_amount || 0;
  }

  const hsnWidth = width <= 32 ? 6 : 8;
  const colW = Math.floor((width - hsnWidth - 3) / 3);
  const lines = [];

  // Header row
  const hdr =
    'HSN'.padEnd(hsnWidth) +
    ' ' +
    'Taxable'.padStart(colW) +
    ' ' +
    'CGST'.padStart(colW) +
    ' ' +
    'SGST'.padStart(colW);
  lines.push(hdr.slice(0, width));

  for (const [hsn, totals] of Object.entries(groups)) {
    const row =
      truncate(hsn, hsnWidth).padEnd(hsnWidth) +
      ' ' +
      paiseToRupee(totals.taxable).toFixed(2).padStart(colW) +
      ' ' +
      paiseToRupee(totals.cgst).toFixed(2).padStart(colW) +
      ' ' +
      paiseToRupee(totals.sgst).toFixed(2).padStart(colW);
    lines.push(row.slice(0, width));
  }

  return lines;
}

/**
 * Format a receipt as an array of plain-text lines.
 *
 * @param {object} sale - Sale record (amounts in paise)
 * @param {Array<object>} items - Sale item records (amounts in paise)
 * @param {object|null} pharmacy - Pharmacy profile
 * @param {{ width?: number }} options - width: 32 (58mm) or 48 (80mm)
 * @returns {string[]}
 */
export function formatReceipt(sale, items, pharmacy, { width = 32 } = {}) {
  const lines = [];
  const SEP = separator('-', width);
  const DSEP = separator('=', width);

  // ── Pharmacy header ──
  lines.push(DSEP);
  lines.push(centerText(truncate(pharmacy?.name || 'PHARMACY', width), width));
  if (pharmacy?.drug_license_no) {
    lines.push(centerText(`DL: ${pharmacy.drug_license_no}`, width));
  }
  if (pharmacy?.gstin) {
    lines.push(centerText(`GSTIN: ${pharmacy.gstin}`, width));
  }
  if (pharmacy?.address_line1) {
    lines.push(centerText(truncate(pharmacy.address_line1, width), width));
  }
  const cityLine = [pharmacy?.city, pharmacy?.state, pharmacy?.pincode]
    .filter(Boolean)
    .join(', ');
  if (cityLine) {
    lines.push(centerText(truncate(cityLine, width), width));
  }
  if (pharmacy?.phone) {
    lines.push(centerText(`Ph: ${pharmacy.phone}`, width));
  }
  lines.push(DSEP);

  // ── Bill header ──
  const invoiceNo = sale.local_invoice_no || sale.invoice_no || '-';
  lines.push(`Bill No: ${invoiceNo}`);
  const dateTimeStr = formatDateTime(sale.sale_date || sale.created_at);
  const [datePart, timePart] = dateTimeStr.split(' ');
  lines.push(`Date: ${datePart}  ${timePart || ''}`);
  const customer = sale.customer_name || 'Walk-in (cash)';
  lines.push(`Customer: ${truncate(customer, width - 10)}`);
  lines.push(SEP);

  // ── Line items ──
  for (const item of items) {
    lines.push(truncate(item.medicine_name || '-', width));
    const batchStr = `Batch:${item.batch_no || '-'}  Exp:${formatExpiry(item.expiry_date)}`;
    lines.push(`  ${truncate(batchStr, width - 2)}`);
    const qtyRate = `  ${item.qty} x ${fmtRs(item.selling_rate || 0)}`;
    lines.push(leftRight(qtyRate, fmtRs(item.total_amount || 0), width));
  }

  lines.push(SEP);

  // ── Totals ──
  lines.push(leftRight('Subtotal:', fmtRs(sale.subtotal || 0), width));
  if (sale.discount_amount > 0) {
    lines.push(leftRight('Discount:', `-${fmtRs(sale.discount_amount)}`, width));
  }
  if (sale.cgst_amount > 0) {
    lines.push(leftRight('CGST:', fmtRs(sale.cgst_amount), width));
  }
  if (sale.sgst_amount > 0) {
    lines.push(leftRight('SGST:', fmtRs(sale.sgst_amount), width));
  }
  if (sale.igst_amount > 0) {
    lines.push(leftRight('IGST:', fmtRs(sale.igst_amount), width));
  }
  if (sale.round_off && sale.round_off !== 0) {
    const sign = sale.round_off > 0 ? '+' : '';
    lines.push(leftRight('Round Off:', `${sign}${fmtRs(sale.round_off)}`, width));
  }
  lines.push(SEP);
  lines.push(leftRight('NET PAYABLE:', fmtRs(sale.net_amount || 0), width));
  lines.push(`Payment: ${(sale.payment_mode || 'cash').toUpperCase()}`);

  // ── HSN Summary ──
  const hsnItems = items.filter((i) => i.hsn_code);
  if (hsnItems.length > 0) {
    lines.push(DSEP);
    lines.push(centerText('HSN Summary', width));
    lines.push(SEP);
    lines.push(...formatHsnSummary(items, width));
  }

  // ── Footer ──
  lines.push(DSEP);
  lines.push(centerText('Thank you!', width));
  lines.push(centerText('Visit again.', width));
  lines.push(DSEP);

  return lines;
}
