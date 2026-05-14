#!/usr/bin/env node
/**
 * build-medicine-db.mjs
 * One-time developer script: reads a CSV of medicines, enriches each record
 * with schedule type, HSN code, GST rate, and category, then writes
 * public/assets/medicines-master.json.
 *
 * Supports two dataset formats:
 *  - Composition-based (11K dataset): has composition/manufacturer/pack_type columns
 *  - Name-based (250K dataset): has name/Chemical Class/Habit Forming/use0-use4 columns
 *    Schedule is detected from the drug name itself (which contains the active ingredient).
 *    Pack type is extracted from the drug name (e.g. "Azithromycin 250mg Tablet" → Tablet).
 *
 * Usage:
 *   node scripts/build-medicine-db.mjs ./medicines.csv
 *   npm run build:meddb -- ./medicines.csv
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { randomUUID } from 'crypto';

// ---------------------------------------------------------------------------
// Schedule X — exact word match (controlled substances, narcotics)
// ---------------------------------------------------------------------------
const SCHEDULE_X = new Set([
  'alprazolam', 'diazepam', 'clonazepam', 'lorazepam', 'nitrazepam',
  'triazolam', 'midazolam', 'zolpidem', 'zopiclone',
  'morphine', 'oxycodone', 'fentanyl', 'buprenorphine', 'methadone',
  'pethidine', 'amphetamine', 'methylphenidate', 'ketamine',
  'phenobarbitone', 'phenobarbital',
]);

// ---------------------------------------------------------------------------
// Schedule H1 — exact word match (restricted antibiotics / analgesics)
// ---------------------------------------------------------------------------
const SCHEDULE_H1 = new Set([
  'tramadol', 'codeine', 'pentazocine',
  'azithromycin', 'clarithromycin', 'erythromycin',
  'ciprofloxacin', 'norfloxacin', 'ofloxacin', 'levofloxacin',
  'moxifloxacin', 'gatifloxacin',
  'rifampicin', 'rifabutin', 'rifaximin',
  'ceftriaxone', 'cefixime', 'cefpodoxime', 'cefuroxime', 'cephalexin',
  'meropenem', 'imipenem', 'vancomycin', 'linezolid',
  'metronidazole', 'tinidazole', 'doxycycline', 'clindamycin',
  'chloramphenicol', 'itraconazole', 'fluconazole', 'hydroxychloroquine',
]);

// ---------------------------------------------------------------------------
// Schedule H — substring match (prescription medicines)
// ---------------------------------------------------------------------------
const SCHEDULE_H_SUBSTRINGS = [
  'pantoprazole', 'omeprazole', 'atorvastatin', 'rosuvastatin',
  'metformin', 'glimepiride', 'amlodipine', 'metoprolol', 'telmisartan',
  'ramipril', 'furosemide', 'montelukast', 'salbutamol', 'budesonide',
  'prednisolone', 'dexamethasone', 'cetirizine', 'domperidone',
  'ondansetron', 'diclofenac', 'ibuprofen', 'celecoxib', 'levothyroxine',
  'warfarin', 'clopidogrel', 'gabapentin', 'pregabalin', 'carbamazepine',
  'amitriptyline', 'sertraline', 'risperidone', 'sildenafil', 'tamsulosin',
  'finasteride', 'losartan', 'valsartan', 'lisinopril', 'enalapril',
  'spironolactone', 'hydrochlorothiazide', 'bisoprolol', 'nebivolol',
  'glibenclamide', 'gliclazide', 'pioglitazone', 'sitagliptin',
  'vildagliptin', 'empagliflozin', 'dapagliflozin', 'insulin',
  'esomeprazole', 'lansoprazole', 'rabeprazole', 'ranitidine', 'famotidine',
  'atenolol', 'propranolol', 'diltiazem', 'verapamil', 'nifedipine',
  'felodipine', 'lercanidipine', 'olmesartan', 'candesartan', 'irbesartan',
  'allopurinol', 'febuxostat', 'colchicine', 'naproxen', 'etoricoxib',
  'aceclofenac', 'mefenamic', 'nimesulide', 'paracetamol',
  'folic', 'ferrous', 'methylcobalamin', 'calcitriol', 'calcium',
  'cholecalciferol', 'anastrozole', 'letrozole',
  'tamoxifen', 'exemestane', 'bicalutamide', 'leuprolide',
  'alendronate', 'risedronate', 'zoledronic', 'denosumab',
  'quetiapine', 'olanzapine', 'haloperidol', 'clozapine', 'aripiprazole',
  'escitalopram', 'fluoxetine', 'paroxetine', 'venlafaxine', 'duloxetine',
  'mirtazapine', 'bupropion',
  'donepezil', 'memantine', 'rivastigmine',
  'levodopa', 'carbidopa', 'pramipexole', 'ropinirole',
  'cefadroxil', 'amoxicillin', 'ampicillin', 'piperacillin', 'cloxacillin',
  'dicloxacillin', 'flucloxacillin', 'cefazolin', 'cefalexin',
  'cefoperazone', 'ceftazidime', 'cefepime', 'aztreonam',
  'gentamicin', 'amikacin', 'tobramycin', 'netilmicin',
  'tetracycline', 'minocycline', 'tigecycline',
  'sulfamethoxazole', 'trimethoprim', 'nitrofurantoin', 'fosfomycin',
  'acyclovir', 'valacyclovir', 'oseltamivir', 'ribavirin',
  'albendazole', 'mebendazole', 'ivermectin', 'praziquantel',
  'nystatin', 'clotrimazole', 'miconazole', 'ketoconazole',
  'terbinafine', 'griseofulvin',
  'digoxin', 'amiodarone', 'flecainide', 'sotalol',
  'heparin', 'enoxaparin', 'rivaroxaban', 'apixaban', 'dabigatran',
  'simvastatin', 'pravastatin', 'fluvastatin',
  'ezetimibe', 'fenofibrate', 'gemfibrozil',
  'theophylline', 'ipratropium', 'tiotropium', 'salmeterol', 'formoterol',
  'fluticasone', 'beclomethasone', 'mometasone', 'ciclesonide',
  'levocabastine', 'azelastine', 'olopatadine', 'ketotifen',
  'fexofenadine', 'loratadine', 'desloratadine', 'levocetirizine',
  'hydrocortisone', 'betamethasone', 'triamcinolone', 'clobetasol',
  'tacrolimus', 'pimecrolimus', 'cyclosporine', 'mycophenolate',
  'azathioprine', 'methotrexate', 'sulfasalazine',
  'leflunomide', 'tofacitinib', 'baricitinib',
  'latanoprost', 'bimatoprost', 'travoprost', 'timolol', 'dorzolamide',
  'brimonidine', 'pilocarpine', 'acetazolamide',
  'tadalafil', 'vardenafil', 'avanafil',
  'testosterone', 'estradiol', 'progesterone', 'norethisterone',
  'medroxyprogesterone', 'dienogest', 'drospirenone',
  'clomiphene', 'gonadotropin', 'follitropin',
  'misoprostol', 'dinoprostone',
  'granisetron', 'palonosetron', 'aprepitant',
  'metoclopramide', 'prochlorperazine', 'promethazine',
  'loperamide', 'racecadotril',
  'lactulose', 'bisacodyl', 'senna',
  'sucralfate', 'antacid',
  'ursodeoxycholic', 'obeticholic', 'cholestyramine',
  'naloxone', 'naltrexone', 'flumazenil',
  'atropine', 'hyoscine', 'glycopyrrolate',
  'neostigmine', 'pyridostigmine',
  'lidocaine', 'bupivacaine', 'ropivacaine', 'lignocaine',
];

// ---------------------------------------------------------------------------
// GST 0% — oncology, HIV, leprosy, dialysis
// ---------------------------------------------------------------------------
const GST_ZERO_SUBSTRINGS = [
  'imatinib', 'trastuzumab', 'bevacizumab', 'rituximab', 'cetuximab',
  'pembrolizumab', 'nivolumab', 'atezolizumab', 'durvalumab',
  'lamivudine', 'tenofovir', 'efavirenz', 'nevirapine', 'zidovudine',
  'lopinavir', 'ritonavir', 'abacavir', 'emtricitabine',
  'dapsone', 'clofazimine',
  'erythropoietin', 'epoietin', 'darbepoetin',
];

// ---------------------------------------------------------------------------
// GST 5% — insulin, ORS, reproductive health essentials, vaccines, biologics
// ---------------------------------------------------------------------------
const GST_FIVE_SUBSTRINGS = [
  'insulin', 'oral rehydration', 'ors', 'levonorgestrel', 'oxytocin',
  'levothyroxine', 'vaccine', 'albumin', 'immunoglobulin',
  'levosalbutamol',
];
const GST_FIVE_SALBUTAMOL_PACK = ['inhaler', 'mdi', 'dpi', 'rotacap', 'respule'];

// ---------------------------------------------------------------------------
// GST 18% — sprays / perfumes / cosmetic packs; vaporubs
// ---------------------------------------------------------------------------
const GST_EIGHTEEN_PACK = ['spray', 'perfume', 'cosmetic'];
const GST_EIGHTEEN_COMPOSITION = ['camphor', 'menthol'];

// ---------------------------------------------------------------------------
// Mapping functions
// ---------------------------------------------------------------------------

/**
 * Tokenise a string into lowercase words.
 * Splits on spaces, commas, parentheses, hyphens, plus signs, slashes.
 */
function tokenise(str) {
  if (!str) return [];
  return str
    .toLowerCase()
    .split(/[\s,()\/+\-]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Determine Schedule type. Priority: X > H1 > H > NONE.
 *  Works on both a composition string and a full drug name like
 *  "Azithromycin 250mg Tablet" (250K dataset style). */
function mapSchedule(text) {
  if (!text) return 'NONE';
  const tokens = tokenise(text);
  const lower = text.toLowerCase();

  for (const token of tokens) {
    if (SCHEDULE_X.has(token)) return 'X';
  }
  for (const token of tokens) {
    if (SCHEDULE_H1.has(token)) return 'H1';
  }
  for (const substr of SCHEDULE_H_SUBSTRINGS) {
    if (lower.includes(substr)) return 'H';
  }
  return 'NONE';
}

/** Determine HSN code from pack type string. */
function mapHSN(packType) {
  if (!packType) return '3004';
  const p = packType.toLowerCase();
  if (/surgical|dressing|cotton|gauze|bandage|syringe|glove/.test(p)) return '3005';
  if (/thermometer|bp monitor|glucometer|nebulizer|oximeter|pulse/.test(p)) return '9018';
  if (/bulk|api|raw material/.test(p)) return '3003';
  return '3004';
}

/** Determine GST percent from a composition or drug name string and pack type. */
function mapGST(text, packType) {
  const comp = (text || '').toLowerCase();
  const pack = (packType || '').toLowerCase();

  for (const substr of GST_ZERO_SUBSTRINGS) {
    if (comp.includes(substr)) return 0;
  }
  for (const substr of GST_FIVE_SUBSTRINGS) {
    if (comp.includes(substr)) return 5;
  }
  if (comp.includes('salbutamol')) {
    for (const p of GST_FIVE_SALBUTAMOL_PACK) {
      if (pack.includes(p)) return 5;
    }
  }
  for (const p of GST_EIGHTEEN_PACK) {
    if (pack.includes(p)) return 18;
  }
  if (GST_EIGHTEEN_COMPOSITION.every((c) => comp.includes(c))) return 18;

  return 12;
}

/** Determine category, unit and default pack_size from pack type string. */
function mapCategoryAndUnit(packType) {
  const p = (packType || '').toLowerCase();

  if (/tablet|tab\b|dt\b|dispersible|chewable/.test(p))
    return { category: 'tablet', unit: 'strip', pack_size: 10 };
  if (/capsule|cap\b|softgel/.test(p))
    return { category: 'capsule', unit: 'strip', pack_size: 10 };
  if (/syrup|suspension|oral solution|linctus/.test(p))
    return { category: 'syrup', unit: 'bottle', pack_size: 1 };
  if (/cream|lotion|gel\b/.test(p))
    return { category: 'cream', unit: 'tube', pack_size: 1 };
  if (/ointment|paste/.test(p))
    return { category: 'ointment', unit: 'tube', pack_size: 1 };
  if (/eye drop|ear drop|nasal drop|ophthalmic|eye\/ear/.test(p))
    return { category: 'drops', unit: 'bottle', pack_size: 1 };
  if (/drop/.test(p))
    return { category: 'drops', unit: 'bottle', pack_size: 1 };
  if (/ampoule|ampule/.test(p))
    return { category: 'injection', unit: 'ampoule', pack_size: 1 };
  if (/injection|inj\b|infusion|for injection/.test(p))
    return { category: 'injection', unit: 'vial', pack_size: 1 };
  if (/inhaler|rotacap|respule|mdi\b|dpi\b/.test(p))
    return { category: 'inhaler', unit: 'piece', pack_size: 1 };
  if (/powder|granules|sachet/.test(p))
    return { category: 'powder', unit: 'sachet', pack_size: 1 };
  if (/bandage|cotton|gauze|surgical|syringe/.test(p))
    return { category: 'surgical', unit: 'box', pack_size: 1 };

  return { category: 'tablet', unit: 'strip', pack_size: 10 };
}

/**
 * Extract dosage form from a drug name string.
 * Used when the CSV has no pack_type column (250K dataset style).
 * e.g. "Azithromycin 250mg Tablet" → "Tablet"
 *      "Insulin Glargine 100 Units/ml Injection" → "Injection"
 */
function extractPackTypeFromName(name) {
  const n = (name || '').toLowerCase();
  if (/\brespule\b/.test(n)) return 'Respule';
  if (/\brotacap\b/.test(n)) return 'Rotacap';
  if (/\binhaler\b|\bmdi\b|\bdpi\b/.test(n)) return 'Inhaler';
  if (/\bampoule?\b/.test(n)) return 'Ampoule';
  if (/\binjection\b|\binj\b|\binfusion\b/.test(n)) return 'Injection';
  if (/\bcapsule\b|\bcap\b|\bsoftgel\b/.test(n)) return 'Capsule';
  if (/\bsyrup\b/.test(n)) return 'Syrup';
  if (/\bsuspension\b/.test(n)) return 'Suspension';
  if (/\bcream\b/.test(n)) return 'Cream';
  if (/\bointment\b/.test(n)) return 'Ointment';
  if (/\bgel\b/.test(n)) return 'Gel';
  if (/\blotion\b/.test(n)) return 'Lotion';
  if (/\bdrop\b/.test(n)) return 'Drops';
  if (/\bsachet\b/.test(n)) return 'Sachet';
  if (/\bgranule/.test(n)) return 'Granules';
  if (/\bpowder\b/.test(n)) return 'Powder';
  if (/\bspray\b/.test(n)) return 'Spray';
  if (/\bsolution\b/.test(n)) return 'Solution';
  if (/\btablet\b|\btab\b/.test(n)) return 'Tablet';
  return '';
}

// ---------------------------------------------------------------------------
// Column name normaliser
// ---------------------------------------------------------------------------

const DRUG_NAME_ALIASES    = ['drug_name', 'name', 'medicine_name', 'medicine name', 'drug name'];
const COMPOSITION_ALIASES  = ['composition', 'generic_name', 'salt', 'generic name', 'ingredients'];
const MANUFACTURER_ALIASES = ['manufacturer', 'manufacturer_name', 'company', 'manufacturer name'];
const PACK_TYPE_ALIASES    = ['pack_type', 'dosage_form', 'type', 'form', 'pack type', 'dosage form', 'product_form'];
const PACK_SIZE_ALIASES    = ['pack_size', 'quantity', 'pack size', 'size'];
// 250K dataset specific columns
const CHEMICAL_CLASS_ALIASES  = ['chemical class', 'chemical_class', 'chemical'];
const HABIT_FORMING_ALIASES   = ['habit forming', 'habit_forming', 'habitforming'];
const USE0_ALIASES            = ['use0', 'use_0', 'uses', 'indication0', 'indications'];

function findColumn(headers, aliases) {
  const lower = headers.map((h) => h.toLowerCase().trim());
  // First: exact match
  for (const alias of aliases) {
    const idx = lower.indexOf(alias);
    if (idx !== -1) return idx;
  }
  // Second: word-boundary match — prevents 'form' matching 'habit forming'
  for (const alias of aliases) {
    const pattern = alias.replace(/[-_\s]+/g, '[\\s_-]+');
    const re = new RegExp(`\\b${pattern}\\b`);
    const idx = lower.findIndex((h) => re.test(h));
    if (idx !== -1) return idx;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// CSV parser — handles quoted fields with commas inside
// ---------------------------------------------------------------------------

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  let quoteChar = null;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === quoteChar) {
        if (line[i + 1] === quoteChar) {
          current += ch;
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else {
      if (ch === '"' || ch === "'") {
        inQuotes = true;
        quoteChar = ch;
      } else if (ch === ',') {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
  }
  result.push(current.trim());
  return result;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const csvPath = process.argv[2];
  if (!csvPath) {
    console.error('Usage: node scripts/build-medicine-db.mjs <path-to-csv> [--limit N]');
    process.exit(1);
  }

  // Parse optional --limit flag: npm run build:meddb -- file.csv --limit 50000
  let limit = 0;
  const limitIdx = process.argv.indexOf('--limit');
  if (limitIdx !== -1 && process.argv[limitIdx + 1]) {
    limit = parseInt(process.argv[limitIdx + 1], 10);
    if (isNaN(limit) || limit <= 0) { console.error('--limit must be a positive integer'); process.exit(1); }
    console.log(`Output cap: ${limit.toLocaleString()} records (priority-first selection)`);
  }

  const resolvedPath = path.resolve(csvPath);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`File not found: ${resolvedPath}`);
    process.exit(1);
  }

  const outDir = path.resolve('public/assets');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'medicines-master.json');

  console.log(`Reading: ${resolvedPath}`);

  const rl = readline.createInterface({
    input: fs.createReadStream(resolvedPath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let headers = null;
  let colDrugName    = -1;
  let colComposition = -1;
  let colManufacturer = -1;
  let colPackType    = -1;
  let colPackSize    = -1;
  // 250K dataset columns
  let colChemicalClass = -1;
  let colHabitForming  = -1;
  let colUse0          = -1;

  const seen = new Map();
  const results = [];
  const now = new Date().toISOString();
  let lineNum = 0;
  let skipped = 0;

  for await (const line of rl) {
    lineNum++;
    if (!line.trim()) continue;

    const fields = parseCSVLine(line);

    if (!headers) {
      headers = fields;
      colDrugName      = findColumn(headers, DRUG_NAME_ALIASES);
      colComposition   = findColumn(headers, COMPOSITION_ALIASES);
      colManufacturer  = findColumn(headers, MANUFACTURER_ALIASES);
      colPackType      = findColumn(headers, PACK_TYPE_ALIASES);
      colPackSize      = findColumn(headers, PACK_SIZE_ALIASES);
      colChemicalClass = findColumn(headers, CHEMICAL_CLASS_ALIASES);
      colHabitForming  = findColumn(headers, HABIT_FORMING_ALIASES);
      colUse0          = findColumn(headers, USE0_ALIASES);

      const mode = colComposition >= 0 ? 'composition-based (11K style)' : 'name-based (250K style)';
      console.log(`\nDataset mode: ${mode}`);
      console.log('Detected columns:');
      console.log(`  drug_name     → col ${colDrugName}     (${colDrugName >= 0 ? headers[colDrugName] : 'NOT FOUND'})`);
      console.log(`  composition   → col ${colComposition}  (${colComposition >= 0 ? headers[colComposition] : 'NOT FOUND — will use drug name for schedule/GST detection'})`);
      console.log(`  manufacturer  → col ${colManufacturer} (${colManufacturer >= 0 ? headers[colManufacturer] : 'NOT FOUND — will be empty'})`);
      console.log(`  pack_type     → col ${colPackType}     (${colPackType >= 0 ? headers[colPackType] : 'NOT FOUND — will extract from drug name'})`);
      console.log(`  pack_size     → col ${colPackSize}     (${colPackSize >= 0 ? headers[colPackSize] : 'NOT FOUND — will use category default'})`);
      console.log(`  chemical_class→ col ${colChemicalClass}(${colChemicalClass >= 0 ? headers[colChemicalClass] : 'NOT FOUND'})`);
      console.log(`  habit_forming → col ${colHabitForming} (${colHabitForming >= 0 ? headers[colHabitForming] : 'NOT FOUND'})`);
      console.log(`  use0          → col ${colUse0}         (${colUse0 >= 0 ? headers[colUse0] : 'NOT FOUND'})\n`);

      if (colDrugName === -1) {
        console.error('ERROR: Could not detect drug name column. Found headers:', headers.join(', '));
        process.exit(1);
      }
      continue;
    }

    const name = (fields[colDrugName] || '').trim();
    if (!name) { skipped++; continue; }

    // composition: from CSV if available; otherwise empty (schedule/GST will use drug name)
    const composition = colComposition >= 0 ? (fields[colComposition] || '').trim() : '';

    // The string used for schedule and GST lookups:
    // prefer explicit composition, fall back to drug name (works for 250K style datasets)
    const mappingText = composition || name;

    // manufacturer: from CSV or empty
    const manufacturer = colManufacturer >= 0 ? (fields[colManufacturer] || '').trim() : '';

    // pack type: from CSV column or extracted from drug name
    const packType = colPackType >= 0
      ? (fields[colPackType] || '').trim()
      : extractPackTypeFromName(name);

    const packSizeRaw = colPackSize >= 0 ? (fields[colPackSize] || '').trim() : '';

    // generic_name display: prefer composition column, then Chemical Class, then empty
    let genericName = composition;
    if (!genericName && colChemicalClass >= 0) {
      genericName = (fields[colChemicalClass] || '').trim();
    }
    if (!genericName && colUse0 >= 0) {
      genericName = (fields[colUse0] || '').trim();
    }

    // Dedup by name + manufacturer
    const dupKey = name.toLowerCase() + '||' + manufacturer.toLowerCase();
    if (seen.has(dupKey)) { skipped++; continue; }
    seen.set(dupKey, true);

    const { category, unit, pack_size: defaultPackSize } = mapCategoryAndUnit(packType);
    let pack_size = defaultPackSize;
    const parsedSize = parseInt(packSizeRaw, 10);
    if (!isNaN(parsedSize) && parsedSize > 0) pack_size = parsedSize;

    // Schedule detection on mappingText (composition or drug name)
    let schedule_type = mapSchedule(mappingText);

    // Habit Forming bump: if no schedule detected but drug is habit-forming → H
    if (schedule_type === 'NONE' && colHabitForming >= 0) {
      const hf = (fields[colHabitForming] || '').toLowerCase().trim();
      if (hf === 'yes' || hf === 'y') schedule_type = 'H';
    }

    const hsn_code   = mapHSN(packType);
    const gst_percent = mapGST(mappingText, packType);

    results.push({
      id: randomUUID(),
      name,
      generic_name: genericName,
      manufacturer,
      composition: genericName,   // both columns carry the same value
      hsn_code,
      gst_percent,
      schedule_type,
      category,
      unit,
      pack_size,
      is_active: 1,
      is_deleted: 0,
      is_from_master_db: 1,
      created_at: now,
      updated_at: now,
      sync_status: 1,
    });

    if (results.length % 10000 === 0) {
      process.stdout.write(`  Processed ${results.length.toLocaleString()} records...\r`);
    }
  }

  console.log(`Total records processed: ${results.length.toLocaleString()}`);
  console.log(`Skipped (blank/duplicate): ${skipped.toLocaleString()}`);

  // Priority-first capping: keep ALL scheduled/special-GST records, fill rest from general pool
  let finalResults = results;
  if (limit > 0 && results.length > limit) {
    const priority = results.filter(m => m.schedule_type !== 'NONE' || m.gst_percent !== 12);
    const normal   = results.filter(m => m.schedule_type === 'NONE'  && m.gst_percent === 12);
    const normalSlots = Math.max(0, limit - priority.length);
    finalResults = [...priority, ...normal.slice(0, normalSlots)];
    console.log(`Capped to ${finalResults.length.toLocaleString()} records:`);
    console.log(`  Priority kept (scheduled / special GST): ${priority.length.toLocaleString()}`);
    console.log(`  General pool used: ${normalSlots.toLocaleString()} of ${normal.length.toLocaleString()}`);
  }

  const schedDist = finalResults.reduce((a, m) => { a[m.schedule_type] = (a[m.schedule_type] || 0) + 1; return a; }, {});
  const gstDist   = finalResults.reduce((a, m) => { a[m.gst_percent]   = (a[m.gst_percent] || 0) + 1;   return a; }, {});
  const catDist   = finalResults.reduce((a, m) => { a[m.category]      = (a[m.category] || 0) + 1;      return a; }, {});

  console.log('Schedule distribution:', schedDist);
  console.log('GST distribution:', gstDist);
  console.log('Category distribution:', catDist);

  const json = JSON.stringify(finalResults);
  fs.writeFileSync(outPath, json, 'utf8');

  const fileSizeMB = (fs.statSync(outPath).size / 1024 / 1024).toFixed(2);
  console.log(`\nWritten: ${outPath}`);
  console.log(`File size: ${fileSizeMB} MB`);
  console.log('\nVerification:');
  console.log(`  node -e "const d=JSON.parse(require('fs').readFileSync('${outPath}')); console.log('Total:',d.length); console.log('Schedule:',d.reduce((a,m)=>{a[m.schedule_type]=(a[m.schedule_type]||0)+1;return a},{})); console.log('Alprazolam:',d.filter(m=>m.name.toLowerCase().includes('alprazolam'))[0]?.schedule_type); console.log('Azithromycin:',d.filter(m=>m.name.toLowerCase().includes('azithromycin'))[0]?.schedule_type); console.log('Insulin GST:',d.filter(m=>m.name.toLowerCase().includes('insulin'))[0]?.gst_percent);"`);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
