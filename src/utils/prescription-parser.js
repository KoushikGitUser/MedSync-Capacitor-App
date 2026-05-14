/**
 * Parse raw OCR text from a prescription into medicine names + quantities.
 *
 * Handles common Indian prescription formats:
 *   - "Tab. Paracetamol 500mg 1-0-1"  (dosage pattern → qty per day × days)
 *   - "Cap. Amoxicillin 250 x 10"     (explicit quantity)
 *   - "Syp. Cough Relief 100ml"       (single unit)
 *   - Free-text lines with medicine names
 *
 * Returns:
 *   { items: [{ rawName: string, qty: number }] }
 */

// Common prefixes on Indian prescriptions
const PREFIX_RE = /^(?:tab\.?|cap\.?|syp\.?|inj\.?|oint\.?|drop\.?|susp\.?|cr\.?|gel\.?|liq\.?|pwd\.?|sach\.?)\s*/i;

// Dosage pattern: "1-0-1", "1-1-1", "0-0-1", etc.
const DOSAGE_RE = /(\d)-(\d)-(\d)/;

// Explicit quantity: "x 10", "× 10", "X10", "qty 10", "= 10"
const EXPLICIT_QTY_RE = /(?:x|×|qty|=)\s*(\d+)/i;

// Strip strength like "500mg", "250 mg", "100ml"
const STRENGTH_RE = /\d+\s*(?:mg|mcg|ml|gm|g|iu|%)\b/gi;

// Lines to skip — headers, doctor info, dates, addresses
const SKIP_RE = /^(?:dr\.?|date|rx|patient|age|sex|name|address|phone|mob|rp|sig|diagnosis|follow|next|days|take|before|after|meal|morning|evening|night|twice|thrice|once|daily|sos|prn|stat|od|bd|tid|qid|hs|ac|pc)\b/i;

// Numbers-only line (bill number, date, etc.)
const NUMBERS_ONLY_RE = /^[\d\s\-\/\.]+$/;

const DEFAULT_DAYS = 5;
const MAX_QTY = 100;

/**
 * Parse prescription text into items.
 * @param {string} text - Raw OCR output
 * @returns {{ items: Array<{ rawName: string, qty: number }> }}
 */
export function parsePrescription(text) {
  if (!text || typeof text !== 'string') return { items: [] };

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const items = [];

  for (const line of lines) {
    // Skip very short lines
    if (line.length < 3) continue;

    // Skip numbers-only lines
    if (NUMBERS_ONLY_RE.test(line)) continue;

    // Skip header / instruction lines
    if (SKIP_RE.test(line)) continue;

    // Skip lines that look like totals or amounts
    if (/total|subtotal|amount|rs\.?|₹|\brupee/i.test(line)) continue;

    let qty = 1;
    let rawName = line;

    // Check for explicit quantity
    const explicitMatch = EXPLICIT_QTY_RE.exec(line);
    if (explicitMatch) {
      qty = Math.min(parseInt(explicitMatch[1]) || 1, MAX_QTY);
      rawName = line.replace(EXPLICIT_QTY_RE, '').trim();
    }

    // Check for dosage pattern (1-0-1 etc.)
    const dosageMatch = DOSAGE_RE.exec(rawName);
    if (dosageMatch) {
      const perDay = (parseInt(dosageMatch[1]) || 0) + (parseInt(dosageMatch[2]) || 0) + (parseInt(dosageMatch[3]) || 0);
      if (perDay > 0) {
        qty = Math.min(perDay * DEFAULT_DAYS, MAX_QTY);
      }
      rawName = rawName.replace(DOSAGE_RE, '').trim();
    }

    // Clean up: remove prefix (Tab., Cap., etc.) for matching but keep in rawName for display
    const cleanName = rawName
      .replace(STRENGTH_RE, '')  // remove "500mg" etc. for cleaner match
      .replace(/[,;.]+$/, '')    // trailing punctuation
      .replace(/\s+/g, ' ')     // normalize whitespace
      .trim();

    // Must have at least 2 alpha characters to be a medicine name
    if (cleanName.length < 2) continue;
    if (!/[a-zA-Z]{2}/.test(cleanName)) continue;

    items.push({
      rawName: rawName.replace(/\s+/g, ' ').trim(),
      qty,
    });
  }

  return { items };
}
