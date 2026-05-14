/**
 * Parse raw OCR text from a supplier invoice into structured data.
 *
 * Handles the most common Indian pharma invoice format:
 *   - Header section with invoice number, date, supplier name
 *   - A table with column headers followed by item rows
 *
 * Returns:
 *   {
 *     supplierName: string,
 *     invoiceNo: string,
 *     invoiceDate: string,   // YYYY-MM-DD or empty
 *     items: [{
 *       rawName: string,
 *       batchNo: string,
 *       expiryDate: string,  // YYYY-MM-DD or empty
 *       qty: number,
 *       rate: number,
 *       mrp: number,
 *     }]
 *   }
 */

const INVOICE_NO_RE = /(?:invoice|inv|bill|challan)\s*(?:no|#|num|number)?[:\s.]+([A-Z0-9][-A-Z0-9/\\]+)/i;
const DATE_RE = /(?:date|dt|dated)[:\s.]+(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})/i;
const SUPPLIER_RE = /(?:from|sold by|billed by|supplier|vendor|distributor)[:\s]+([^\n]{3,60})/i;

// Column header keywords — used to locate the table header row
const COL_KEYWORDS = {
  name: ['product', 'medicine', 'item', 'description', 'drug', 'particular', 'particulars', 'goods', 'narration'],
  batch: ['batch', 'b.no', 'b.num', 'lot', 'lot no', 'batch no'],
  expiry: ['expiry', 'exp', 'exp.date', 'expdate', 'exp date', 'mfg'],
  qty: ['qty', 'quantity', 'pcs', 'units', 'nos', 'pack', 'strips'],
  rate: ['rate', 'price', 'pur.rate', 'purchase', 'cost', 'p.rate', 'net rate', 'pur rate'],
  mrp: ['mrp', 'mxp', 'm.r.p', 'max retail'],
};

/**
 * Try to parse a date string like dd/mm/yyyy or mm/yy into YYYY-MM-DD.
 */
function normalizeDate(raw) {
  if (!raw) return '';
  const parts = raw.split(/[\/\-\.]/);
  if (parts.length === 3) {
    let [a, b, c] = parts;
    if (c.length === 2) c = '20' + c;
    // Could be dd/mm/yyyy or mm/dd/yyyy — assume dd/mm/yyyy (Indian standard)
    return `${c}-${b.padStart(2, '0')}-${a.padStart(2, '0')}`;
  }
  if (parts.length === 2) {
    // mm/yy — use first day of month
    let [m, y] = parts;
    if (y.length === 2) y = '20' + y;
    return `${y}-${m.padStart(2, '0')}-01`;
  }
  return '';
}

/**
 * Score a row for how likely it is to be a column header row.
 * Returns score 0-N (higher = more confident).
 */
function scoreHeaderRow(cells, keywords) {
  let score = 0;
  const combined = cells.join(' ').toLowerCase();
  for (const variants of Object.values(keywords)) {
    if (variants.some((kw) => combined.includes(kw))) score++;
  }
  return score;
}

/**
 * Given a header row (array of strings), return a map of
 * column type → column index (or -1 if not found).
 */
function detectColumnIndices(headerCells, keywords) {
  const result = { name: -1, batch: -1, expiry: -1, qty: -1, rate: -1, mrp: -1 };
  headerCells.forEach((cell, i) => {
    const c = cell.toLowerCase().trim();
    for (const [type, variants] of Object.entries(keywords)) {
      if (result[type] === -1 && variants.some((kw) => c.includes(kw))) {
        result[type] = i;
      }
    }
  });
  return result;
}

/**
 * Split a line into cells — try tab first, then 2+ spaces.
 */
function splitCells(line) {
  if (line.includes('\t')) return line.split('\t').map((c) => c.trim());
  // Split on 2+ whitespace
  return line.split(/\s{2,}/).map((c) => c.trim()).filter(Boolean);
}

/**
 * Check whether a row looks like a data row (has a number somewhere).
 */
function isDataRow(cells) {
  return cells.some((c) => /\d/.test(c)) && cells.length >= 2;
}

/**
 * Main parser.
 * @param {string} text - Raw OCR output
 * @param {Array} medicines - All medicines from DB for fuzzy matching
 * @param {Object} aliases - Supplier-specific extra keywords per column type
 *   e.g. { qty: ['pack', 'strips'], rate: ['net rate'] }
 * @returns {object}
 */
export function parseInvoice(text, medicines = [], aliases = {}) {
  // Build effective keyword map: base keywords merged with supplier-specific aliases
  const keywords = {};
  for (const key of Object.keys(COL_KEYWORDS)) {
    const extra = aliases[key]
      ? aliases[key].map((a) => a.toLowerCase().trim()).filter(Boolean)
      : [];
    keywords[key] = [...COL_KEYWORDS[key], ...extra];
  }

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  // ── Header extraction ──────────────────────────────────────────────────
  const headerBlock = lines.slice(0, 20).join('\n');

  const invoiceNoMatch = INVOICE_NO_RE.exec(headerBlock);
  const invoiceNo = invoiceNoMatch ? invoiceNoMatch[1].trim() : '';

  const dateMatch = DATE_RE.exec(headerBlock);
  const invoiceDate = dateMatch ? normalizeDate(dateMatch[1]) : '';

  // Supplier: first non-empty line that looks like a name (often first or second line)
  const supplierMatch = SUPPLIER_RE.exec(headerBlock);
  let supplierName = supplierMatch ? supplierMatch[1].trim() : '';
  if (!supplierName && lines.length > 0) {
    // Heuristic: first line with 3+ chars that isn't a number/date is likely pharmacy/supplier name
    const candidateLine = lines.find(
      (l) => l.length >= 3 && !/^\d/.test(l) && !/invoice|bill|gst|gstin/i.test(l)
    );
    supplierName = candidateLine || '';
  }

  // ── Table detection ────────────────────────────────────────────────────
  let headerRowIdx = -1;
  let bestScore = 0;

  lines.forEach((line, i) => {
    const cells = splitCells(line);
    const score = scoreHeaderRow(cells, keywords);
    if (score > bestScore) {
      bestScore = score;
      headerRowIdx = i;
    }
  });

  const items = [];

  if (headerRowIdx >= 0 && bestScore >= 2) {
    const colMap = detectColumnIndices(splitCells(lines[headerRowIdx]), keywords);

    for (let i = headerRowIdx + 1; i < lines.length; i++) {
      const cells = splitCells(lines[i]);
      if (!isDataRow(cells)) continue;

      // Skip obvious subtotal / total rows
      const rowText = cells.join(' ').toLowerCase();
      if (/total|subtotal|grand|tax|gst|cgst|sgst|igst|discount/.test(rowText)) continue;

      const rawName = colMap.name >= 0 ? (cells[colMap.name] || '').trim() : cells[0] || '';
      if (!rawName || rawName.length < 2) continue;

      const batchRaw = colMap.batch >= 0 ? (cells[colMap.batch] || '') : '';
      const expiryRaw = colMap.expiry >= 0 ? (cells[colMap.expiry] || '') : '';
      const qtyRaw = colMap.qty >= 0 ? cells[colMap.qty] : '';
      const rateRaw = colMap.rate >= 0 ? cells[colMap.rate] : '';
      const mrpRaw = colMap.mrp >= 0 ? cells[colMap.mrp] : '';

      const qty = parseInt(qtyRaw) || 0;
      const rate = parseFloat(rateRaw) || 0;
      const mrp = parseFloat(mrpRaw) || 0;

      items.push({
        rawName,
        batchNo: batchRaw.trim(),
        expiryDate: normalizeDate(expiryRaw),
        qty,
        rate,
        mrp,
      });
    }
  }

  return { supplierName, invoiceNo, invoiceDate, items };
}

/**
 * Fuzzy match a medicine name against the database list.
 * Reuses the same logic as PurchaseCsvImportPage.
 */
export function fuzzyMatch(name, medicines) {
  if (!name || !medicines?.length) return null;
  const q = name.toLowerCase();
  return (
    medicines.find(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        q.includes(m.name.toLowerCase()) ||
        (m.generic_name && m.generic_name.toLowerCase().includes(q))
    ) || null
  );
}
