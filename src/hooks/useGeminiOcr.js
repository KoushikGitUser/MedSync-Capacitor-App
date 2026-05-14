import { useState, useCallback } from 'react';
import { storageAdapter } from '@/services/storage-adapter';
import { deviceRegistrationService } from '@/services/device-registration.service';

// SQLite settings key
const GEMINI_SETTING_KEY = 'gemini_api_key';
// Legacy localStorage key — kept only for one-time migration
const GEMINI_LEGACY_LS_KEY = 'medsync:gemini_api_key';

export const GEMINI_MODEL = 'gemini-2.5-flash';

// In-memory cache populated by initGeminiApiKey() at app startup.
// Keeps getGeminiApiKey() synchronous for renders/callbacks.
let _cachedKey = '';

/**
 * Load Gemini API key from SQLite into memory.
 * Migrates any existing localStorage key to SQLite on first run.
 * Call once in App.jsx bootstrap after db.init().
 */
export async function initGeminiApiKey() {
  try {
    let key = await storageAdapter.getSetting(GEMINI_SETTING_KEY);
    if (!key) {
      // One-time migration: move legacy localStorage key to SQLite
      const legacy = localStorage.getItem(GEMINI_LEGACY_LS_KEY);
      if (legacy) {
        key = legacy;
        await storageAdapter.setSetting(GEMINI_SETTING_KEY, key);
        localStorage.removeItem(GEMINI_LEGACY_LS_KEY);
      }
    }
    _cachedKey = key || '';
    console.log('[GeminiOcr] initGeminiApiKey loaded key ending:', _cachedKey ? _cachedKey.slice(-6) : '(none)');
  } catch (e) {
    console.error('[GeminiOcr] initGeminiApiKey error:', e);
    // DB not ready — fall back to localStorage (web mode)
    _cachedKey = localStorage.getItem(GEMINI_LEGACY_LS_KEY) || '';
  }
}

/** Synchronous read from in-memory cache. Always valid after initGeminiApiKey(). */
export function getGeminiApiKey() {
  return _cachedKey;
}

/** Save key to SQLite (native) or localStorage (web). Updates in-memory cache immediately. */
export async function saveGeminiApiKey(key) {
  const trimmed = key.trim();
  console.log('[GeminiOcr] saveGeminiApiKey called with key ending:', trimmed ? trimmed.slice(-6) : '(empty)');
  _cachedKey = trimmed;
  try {
    if (trimmed) {
      await storageAdapter.setSetting(GEMINI_SETTING_KEY, trimmed);
      console.log('[GeminiOcr] saveGeminiApiKey: SQLite write SUCCESS');
    } else {
      await storageAdapter.deleteSetting(GEMINI_SETTING_KEY);
      console.log('[GeminiOcr] saveGeminiApiKey: SQLite delete SUCCESS');
    }
  } catch (saveErr) {
    console.error('[GeminiOcr] saveGeminiApiKey: SQLite write FAILED, falling back to localStorage:', saveErr);
    // Fallback for web mode
    if (trimmed) {
      localStorage.setItem(GEMINI_LEGACY_LS_KEY, trimmed);
    } else {
      localStorage.removeItem(GEMINI_LEGACY_LS_KEY);
    }
  }
}

const INVOICE_PROMPT = `You are a pharmacy invoice data extractor for Indian pharma wholesale invoices.

CRITICAL INSTRUCTION — READ ROW BY ROW:
Step 1: First, identify the column headers in the table (e.g. Name, Pack, HSN, Batch, Expiry, Qty, Free, Rate, MRP, Disc%, Amount, etc.). Note their left-to-right order.
Step 2: For EACH row, read ALL values strictly from left to right within that SINGLE row. Do NOT jump to another row while reading. Every value you extract for a row must come from the SAME horizontal line.
Step 3: After extracting each row, mentally verify: does qty × rate for this row roughly match the "Amount" column (if present) for this same row? If not, re-read that row.

Extract:
1. supplierName: the seller/supplier company name (NOT the buyer/receiver)
2. invoiceNo: the invoice or bill number
3. invoiceDate: the invoice date as YYYY-MM-DD (empty string if unclear)
4. grandTotal: the final total/net amount printed on the invoice. Look for "Grand Total", "Net Amount", "Bill Amount", "Total" etc. Return as a decimal number (0 if not found).
5. items: every product/medicine line item in the SAME ORDER as they appear (top to bottom)

For each line item, reading strictly within that one row:
- rawName: the full medicine/product name exactly as printed
- pack: pack size as printed (e.g. "10*15", "225ML", "60ML", "1*30") — empty string if absent
- hsnCode: HSN code (e.g. "30049099") — empty string if absent
- batchNo: batch number — empty string if absent
- expiryDate: expiry as YYYY-MM (e.g. "2026-03") — no day — empty string if absent
- qty: quantity as a plain integer
- freeQty: free/bonus quantity as integer. From scheme like "50+5" take the number AFTER "+". Or from a "Free"/"Bonus" column. (0 if none)
- gstPercent: the total GST rate for this item as a plain number (e.g. 12 for 12%).
  Use the methods STRICTLY IN ORDER — stop at the first one that gives a result:
  1st PRIORITY — Direct rate column: header "GST%", "GST Rate", "Tax%", "VAT%", "T.GST", "Tax Rate"
  2nd PRIORITY — Split CGST%+SGST% columns: ADD them (e.g. 6%+6% = 12%). These are the most common on intra-state invoices.
  3rd PRIORITY — IGST% column (inter-state invoices): use that value directly as the full rate.
  4th PRIORITY — GST rate printed in the item row text: e.g. "AMOXICILLIN 12%" or "@5%" next to the name.
  5th PRIORITY — Back-calculate from per-row amount columns: round((CGST_amt + SGST_amt) / Taxable_amt × 100) → nearest slab
  6th PRIORITY — Back-calculate from IGST amount: round(IGST_amt / Taxable_amt × 100) → nearest slab
  LAST RESORT (only if NONE of the above found anything) — HSN prefix guess: 3004→12, 3002→5, 3001→0, 2106/2202→18
  IMPORTANT: Valid Indian GST slabs are ONLY 0, 5, 12, 18, 28. Always snap to nearest slab.
  Return 0 ONLY if the invoice truly has zero GST information anywhere (extremely rare).
- rate: the purchase/cost rate per unit as decimal (what the distributor charges the pharmacy).
  If the invoice has BOTH a "Rate" column AND an "MRP" column but NO explicit selling rate column,
  then "Rate" on that invoice IS the selling rate — in that case set rate = 0 and sRate = that value.
- sRate: the selling rate / retail price per unit as decimal. Look for columns or labels like
  "S.Rate", "S. Rate", "S Rate", "Sale Rate", "Selling Rate", "Sell Rate", "SR", "Retail Rate",
  "RSP", "Retail", "Selling Price", "Sale Price", "SP", "Unit Sale Price".
  Also set sRate when the "Rate" column is the selling rate (see rule above).
  This is the price at which the retailer sells to the customer — usually ≤ MRP.
  (0 if the invoice has no selling rate at all)
- mrp: MRP / Maximum Retail Price as decimal (0 if absent)
- discountPercent: discount percentage as decimal (0 if none)

Rules:
- NEVER mix values from different rows. Each item's values must all come from the same table row.
- Skip totals, subtotals, tax summary rows, and blank rows
- qty must be a number (strip "PCS", "NOS", "STRIPS")
- rate and mrp must be numbers (strip currency symbols)
- If the invoice has an "Amount" column per row, use it as a sanity check: qty × rate − discount should approximately equal that amount

Return ONLY valid JSON:
{
  "supplierName": "string",
  "invoiceNo": "string",
  "invoiceDate": "YYYY-MM-DD or empty string",
  "grandTotal": 0.0,
  "items": [
    {
      "rawName": "string",
      "pack": "string",
      "hsnCode": "string",
      "batchNo": "string",
      "expiryDate": "YYYY-MM or empty string",
      "gstPercent": 0,
      "qty": 0,
      "freeQty": 0,
      "rate": 0.0,
      "sRate": 0.0,
      "mrp": 0.0,
      "discountPercent": 0.0
    }
  ]
}`;

const VERIFY_PROMPT = `You are a pharmacy invoice data verifier. I extracted data from this invoice image but my calculated total does not match.

Invoice printed grand total: {{INVOICE_TOTAL}}
My calculated total (sum of qty × rate per row): {{OUR_TOTAL}}
Difference: {{DIFFERENCE}}

Here are my extracted items:
{{ITEMS_JSON}}

TASK — Do a ROW-BY-ROW cross-check:
For EACH row in the invoice table (top to bottom):
1. Find the corresponding item in my list by matching the medicine name
2. Compare qty, rate, mrp, discountPercent from the image against my values
3. Read strictly within that single row — do NOT mix values from adjacent rows
4. If the invoice has an "Amount" column, verify: qty × rate − discount approximately equals row amount
5. If ANY value is wrong, correct it and set "corrected": true

Also check:
- Did I miss any rows? If so, add them.
- Did I duplicate any rows? If so, remove the duplicate.

Return the CORRECTED full items array with ONLY valid JSON:
{
  "items": [
    {
      "rawName": "string",
      "pack": "string",
      "hsnCode": "string",
      "batchNo": "string",
      "expiryDate": "YYYY-MM or empty string",
      "qty": 0,
      "freeQty": 0,
      "rate": 0.0,
      "mrp": 0.0,
      "discountPercent": 0.0,
      "corrected": false
    }
  ]
}`;

/**
 * Convert any image file to a JPEG blob via canvas.
 * Fixes HEIC (iOS default format) which Gemini does not accept.
 * Also corrects EXIF rotation so Gemini sees an upright image.
 */
async function toJpeg(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('canvas.toBlob failed'))),
      'image/jpeg',
      0.92
    );
  });
}

/**
 * Read a file/blob as base64 data URL, return just the base64 part.
 */
function readAsBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

// Timeout (ms) for each Gemini API call.
// With thinkingBudget:0, responses are typically <10s. 90s catches genuine network stalls.
const GEMINI_TIMEOUT_MS = 90_000;

/**
 * Send prompt + optional image to Gemini and return parsed JSON.
 */
async function callGemini(prompt, base64) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new Error('GEMINI_KEY_MISSING');
  console.log('[GeminiOcr] using key ending:', apiKey.slice(-6));

  const parts = [{ text: prompt }];
  if (base64) {
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: base64 } });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0,
            response_mime_type: 'application/json',
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
        signal: controller.signal,
      }
    );
  } catch (fetchErr) {
    clearTimeout(timeoutId);
    // Label AbortController timeouts clearly so callers don't fall back to Tesseract
    if (fetchErr.name === 'AbortError') throw new Error('GEMINI_TIMEOUT');
    throw fetchErr;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    const msg = err?.error?.message || `Gemini API error ${response.status}`;
    console.error('[GeminiOcr] API error:', msg, err);

    if (response.status === 429) {
      const quota = err?.error?.details?.find(d => d['@type']?.includes('QuotaFailure'));
      console.error('[GeminiOcr] Rate limited. Quota:', JSON.stringify(quota));
      throw new Error('GEMINI_RATE_LIMITED');
    }

    throw new Error(msg);
  }

  const result = await response.json();
  console.log('[GeminiOcr] raw response:', JSON.stringify(result).slice(0, 500));

  const text = result.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

  // Strip markdown code fences if Gemini wraps the JSON
  const clean = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(clean);
  } catch (e) {
    console.error('[GeminiOcr] JSON parse failed, raw text:', text.slice(0, 500));
    throw new Error('Gemini returned invalid JSON');
  }
}

/**
 * Verify scanned items against the invoice image (exported for use by scan page).
 */
export async function verifyItems(base64, items, invoiceTotal, ourTotal) {
  const diff = Math.abs(invoiceTotal - ourTotal).toFixed(2);
  const prompt = VERIFY_PROMPT
    .replace('{{INVOICE_TOTAL}}', invoiceTotal.toFixed(2))
    .replace('{{OUR_TOTAL}}', ourTotal.toFixed(2))
    .replace('{{DIFFERENCE}}', diff)
    .replace('{{ITEMS_JSON}}', JSON.stringify(items, null, 2));

  return callGemini(prompt, base64);
}

/**
 * Hook that uses Google Gemini Flash to parse invoice images.
 * Returns recognize(file), progress, and the last base64 for verification reuse.
 */
export default function useGeminiOcr() {
  const [progress, setProgress] = useState(0);
  const [lastBase64, setLastBase64] = useState(null);

  const recognize = useCallback(async (imageFile) => {
    const apiKey = getGeminiApiKey();
    if (!apiKey) throw new Error('GEMINI_KEY_MISSING');

    setProgress(10);

    // Convert to JPEG (handles HEIC + EXIF rotation)
    const jpeg = await toJpeg(imageFile);

    // Convert to base64
    const base64 = await readAsBase64(jpeg);

    setLastBase64(base64); // keep for legacy consumers
    setProgress(30);

    // Call Gemini
    const parsed = await callGemini(INVOICE_PROMPT, base64);

    setProgress(100);

    // Ping backend to track scan usage (fire-and-forget, never blocks OCR)
    deviceRegistrationService.pingScan();

    // Attach base64 directly so callers never read stale React state
    return { ...parsed, _base64: base64 };
  }, []);

  return { recognize, progress, lastBase64 };
}
