/**
 * HSN code → GST rate (%) lookup for Indian pharmaceutical products.
 *
 * Source: GST Council rate schedules (Chapter 30 — Pharmaceutical Products,
 * and related chapters commonly found on pharmacy invoices).
 *
 * Keyed by 4-digit HSN prefix (most specific). Falls back to 2-digit chapter.
 * Returns null when the HSN is unknown — caller should use medicine DB value.
 */

const HSN4_GST = {
  // ── Chapter 30 — Pharmaceutical Products ──────────────────────────────────
  '3001': 0,   // Glands and other organs; heparin and salts
  '3002': 5,   // Blood products, vaccines, antisera, toxins
  '3003': 12,  // Medicaments — mixed, not in dosage form
  '3004': 12,  // Medicaments — unmixed, dosage form (MOST COMMON)
  '3005': 12,  // Wadding, gauze, bandages for pharmaceutical use
  '3006': 12,  // Pharmaceutical goods (reagents, contraceptives, dental cement)

  // ── Chapter 29 — Organic Chemicals (bulk pharma) ──────────────────────────
  '2936': 5,   // Provitamins, vitamins (bulk)
  '2937': 0,   // Hormones, prostaglandins (bulk)
  '2939': 0,   // Alkaloids (bulk)
  '2941': 0,   // Antibiotics (bulk, not in dosage form)

  // ── Chapter 28 — Inorganic Chemicals ──────────────────────────────────────
  '2843': 0,   // Colloidal precious metals; salts

  // ── Chapter 21 / 22 — Food/Nutraceuticals ────────────────────────────────
  '2106': 18,  // Food supplements, protein powders, nutraceuticals
  '2202': 18,  // Protein drinks, health beverages

  // ── Chapter 33 — Personal Care / Cosmetics ────────────────────────────────
  '3303': 28,  // Perfumes
  '3304': 28,  // Skin care (cosmetic)
  '3305': 18,  // Hair preparations
  '3306': 18,  // Oral/dental hygiene
  '3307': 18,  // Pre/after-shave, deodorants, bath preparations

  // ── Chapter 90 — Medical Instruments / Devices ────────────────────────────
  '9018': 12,  // Syringes, needles, medical/surgical instruments
  '9019': 12,  // Mechano-therapy appliances, massage apparatus
  '9020': 12,  // Breathing appliances
  '9021': 12,  // Orthopaedic appliances, fracture appliances
  '9022': 12,  // X-ray / radiation apparatus

  // ── Chapter 40 — Rubber / Gloves ─────────────────────────────────────────
  '4014': 12,  // Rubber articles (surgical gloves, tubing)
  '4015': 12,  // Surgical/medical gloves

  // ── Chapter 63 — Textiles ─────────────────────────────────────────────────
  '6307': 5,   // Masks, PPE items

  // ── Chapter 84/85 — Equipment ─────────────────────────────────────────────
  '8419': 18,  // Sterilising equipment
  '8713': 5,   // Wheelchairs
  '8714': 5,   // Parts for wheelchairs
};

// 2-digit chapter fallbacks (used when 4-digit prefix not found)
const HSN2_GST = {
  '30': 12,  // Pharmaceutical products — default 12%
  '90': 12,  // Medical instruments — default 12%
  '29': 12,  // Organic chemicals — default 12%
  '28': 18,  // Inorganic chemicals — default 18%
};

/**
 * Look up GST rate for a given HSN code.
 * @param {string} hsnCode - HSN code (4, 6, or 8 digits)
 * @returns {number|null} GST rate %, or null if unknown
 */
export function gstRateFromHsn(hsnCode) {
  if (!hsnCode) return null;
  const clean = String(hsnCode).replace(/\s|-/g, '').trim();
  if (clean.length < 2) return null;

  const prefix4 = clean.slice(0, 4);
  if (HSN4_GST[prefix4] !== undefined) return HSN4_GST[prefix4];

  const prefix2 = clean.slice(0, 2);
  if (HSN2_GST[prefix2] !== undefined) return HSN2_GST[prefix2];

  return null; // unknown — don't guess
}
