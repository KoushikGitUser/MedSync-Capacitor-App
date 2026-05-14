# MedSync — Pharmacy POS & Management App

React + Vite + Capacitor (Android) pharmacy management application with a real 2,22,826-medicine Indian drug database.

---

## Tech Stack

| Layer | Technology |
|---|---|
| UI | React 19, Tailwind CSS |
| Build | Vite 7 |
| Mobile | Capacitor 8 (Android) |
| Database | SQLite via `@capacitor-community/sqlite` (native) / localStorage (browser dev) |
| i18n | i18next + react-i18next |
| State | Zustand |
| PDF | jsPDF + jsPDF-AutoTable |

---

## Project Structure

```
medsync-app/
├── public/
│   └── assets/
│       └── medicines-master.json     # 2,22,826 enriched medicine records (88.95 MB)
├── scripts/
│   └── build-medicine-db.mjs        # One-time CSV → JSON enrichment script
├── sample-medicines.csv             # 20-record test CSV (250K dataset format)
├── src/
│   ├── components/
│   │   └── onboarding/
│   │       └── Step4MedicineDb.jsx  # Onboarding step: seeds DB with progress bar
│   ├── data/
│   │   └── medicine-seed-data.js   # 55 hand-crafted fallback medicines
│   └── services/
│       ├── medicine.service.js     # seedFromMasterDB() + seedSampleData()
│       └── medicine-storage-adapter.js  # bulkInsertMedicines(), native + browser
└── android/
    └── app/src/main/assets/public/ # Capacitor-synced web assets (incl. medicines JSON)
```

---

## Medicine Database Pipeline

### Overview

The app ships with a real Indian medicine dataset instead of hand-crafted samples. The pipeline runs once at development time and commits the output JSON to the repo.

```
CSV (Kaggle) → scripts/build-medicine-db.mjs → public/assets/medicines-master.json
                                                         ↓
                                              App fetches on first launch
                                                         ↓
                                         Inserted in 500-record SQLite batches
                                                         ↓
                                              Progress bar on Step 4 onboarding
```

### Source Dataset

**Dataset:** [250K Medicines Usage, Side Effects and Substitutes](https://www.kaggle.com/datasets/shudhanshusingh/250k-medicines-usage-side-effects-and-substitutes)
**Author:** shudhanshusingh on Kaggle
**Raw rows:** 2,48,227 → after dedup: **2,22,826 unique records**

**CSV column format:**
```
name, substitute0-4, sideEffect0-41, use0-4, Chemical Class, Habit Forming, Therapeutic Class, Action Class
```

> No `composition`, `manufacturer`, or `pack_type` columns exist in this dataset.
> The script handles this automatically (see Enrichment Logic below).

### Regenerating the JSON

```bash
# Download CSV from Kaggle first, then:
npm run build:meddb -- ~/Downloads/medicine_dataset.csv

# With a record cap (priority-first — all scheduled/special-GST records kept):
npm run build:meddb -- ~/Downloads/medicine_dataset.csv --limit 50000
```

### Enrichment Logic

Since the 250K dataset has no composition/manufacturer/pack_type columns, the script uses:

| Field needed | Source used |
|---|---|
| Schedule type | Drug **name** tokenised (e.g. "Azithromycin 250mg Tablet" → H1) |
| Pack type / category | Extracted from drug **name** (e.g. "…Injection" → injection/vial) |
| GST rate | Drug name substring match (insulin → 5%, imatinib → 0%, etc.) |
| HSN code | Pack type (default 3004, surgical → 3005, devices → 9018) |
| Generic name | `Chemical Class` column → fallback `use0` column |
| Manufacturer | Empty (not in dataset) |
| Habit Forming bump | If `Habit Forming = Yes` and schedule = NONE → bumped to H |

**Schedule priority:** X > H1 > H > NONE

**Schedule X keywords (exact word match):**
alprazolam, diazepam, clonazepam, morphine, oxycodone, fentanyl, buprenorphine, ketamine, zolpidem, phenobarbital, etc.

**Schedule H1 keywords (exact word match):**
azithromycin, ciprofloxacin, cefixime, linezolid, metronidazole, rifampicin, vancomycin, hydroxychloroquine, tramadol, etc.

**Schedule H keywords (substring match):**
metformin, atorvastatin, amlodipine, omeprazole, insulin, salbutamol, gabapentin, sertraline, warfarin, etc.

**GST rates:**
- 0% — oncology (imatinib, trastuzumab), HIV (tenofovir, efavirenz), leprosy (dapsone), dialysis (erythropoietin)
- 5% — insulin, oral rehydration salts, levothyroxine, salbutamol inhalers, vaccines, albumin
- 18% — spray/perfume/cosmetic packs, camphor+menthol combinations
- 12% — everything else (default)

### Output Stats (current medicines-master.json)

Capped at **50,000 records** (priority-first) for pilot APK size. All scheduled and special-GST
drugs from the full 2,22,826 dataset are retained — only the general OTC pool is trimmed.
When the Laravel backend is ready, the full 2,22,826 dataset can be served post-install instead.

| Metric | Value |
|---|---|
| Total records | 50,000 |
| Full dataset size | 2,22,826 |
| File size (raw) | 19.89 MB |
| File size (gzip, served) | ~3–4 MB |
| Priority kept (scheduled / special GST) | 7,018 (100% of full dataset) |
| General pool sampled | 42,982 of 2,15,808 |
| Schedule X | 13 (all) |
| Schedule H1 | 87 (all) |
| Schedule H | 6,114 (all) |
| Schedule NONE | 43,786 |
| GST 0% | 3 (all) |
| GST 5% | 446 (all) |
| GST 12% | 49,168 |
| GST 18% | 383 (all) |

To rebuild with full dataset (post-pilot, when serving from backend):
```bash
npm run build:meddb -- ~/Downloads/medicine_dataset.csv
```

---

## Onboarding — Step 4 (Medicine DB)

On first launch, Step 4 seeds the local SQLite database:

1. Tries to `fetch('/assets/medicines-master.json')`
2. If found → inserts in batches of 500 with a live progress bar
3. If fetch fails (JSON not present) → falls back to 55 hand-crafted sample medicines

**Progress bar** shows `loaded / total` count and percentage during the insert loop.
Each batch yields via `setTimeout(0)` so React can re-render between transactions.

**Insert performance:** ~100 SQLite transactions of 500 records each (~1–2s per transaction on device).

---

## Development

```bash
npm install          # install dependencies
npm run dev          # start Vite dev server (HTTPS)
npm run build        # production build → dist/
npm run preview      # preview production build locally
npm run cap:build    # build + sync to android/
npm run cap:open     # open in Android Studio
```

---

## Fallback Medicine List

If `medicines-master.json` is not present (e.g. browser dev mode, localStorage quota exceeded), the app seeds with 55 hand-crafted Indian medicines covering:

- Tablets: Dolo 650, Pan 40, Metformin 500, Atorvastatin 10, Telmisartan 40, Losartan 50, Glimepiride 1, Levothyroxine 50, Ranitidine 150, Domperidone 10, Ecosprin 75, Allegra 120, Montelukast 10, Cetirizine 10, Combiflam, Zincovit, Shelcal 500, B Complex Forte, Becosules, Alprazolam 0.25, Diazepam 5, Tramadol 50, Codeine Phosphate 15
- Syrups: Calpol 250, Benadryl, Grilinctus
- Creams/Ointments: Betadine, Soframycin, Candid
- Drops: Nasivion, Ciprofloxacin Eye Drops
- Injections: Monocef 1g, Voveran 75
- Inhalers: Asthalin, Budecort 200
- Powder: ORS
- Others: Volini Spray, Band-Aid, Vicks VapoRub, Liv 52

---

## Database Schema (medicines table)

```sql
id              TEXT PRIMARY KEY
name            TEXT NOT NULL
generic_name    TEXT
manufacturer    TEXT
composition     TEXT
hsn_code        TEXT    -- '3004' | '3005' | '9018' | '3003'
gst_percent     REAL    -- 0 | 5 | 12 | 18
schedule_type   TEXT    -- 'NONE' | 'H' | 'H1' | 'X'
category        TEXT    -- 'tablet' | 'capsule' | 'syrup' | 'injection' | ...
unit            TEXT    -- 'strip' | 'bottle' | 'vial' | 'tube' | ...
pack_size       INTEGER
is_active       INTEGER DEFAULT 1
is_deleted      INTEGER DEFAULT 0
is_from_master_db INTEGER DEFAULT 0
created_at      TEXT
updated_at      TEXT
sync_status     INTEGER DEFAULT 0
```

FTS5 full-text search is set up on `name, generic_name, manufacturer, composition` with auto-sync triggers.

---

## Future Optimisations (Planned)

- **Pre-split JSON chunks** — split into 100 files × ~2,228 records for resumable loading
- **Compressed asset** — ship a `.json.gz` and decompress in a Web Worker before inserting
- **Pre-populated SQLite DB** — ship a `.db` file directly, zero insert time on first launch
- **Capacitor asset compression** — reduce APK size before Google Play submission
