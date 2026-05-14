import { medicineStorageAdapter } from './medicine-storage-adapter';
import { db } from './db';
import BRAND_MEDICINES from '@/data/medicine-brands.json';
import { CASH_SUPPLIER_ID, CASH_SUPPLIER_NAME } from '@/constants/defaultSupplier';

const BATCH_SIZE = 500;
// localStorage has a ~5 MB limit — 5 000 records ≈ 2.2 MB, safely within budget
const LS_SEED_LIMIT = 5000;

// Version flag stored in localStorage — bump this number whenever medicine-brands.json
// is updated so existing users get the new entries on next app launch.
const BRAND_SEEDS_KEY = 'medsync:brand_seeds_v';
const BRAND_SEEDS_VERSION = 2;

const SUPPLIER_SEEDS_KEY = 'medsync:supplier_seeds_v';
const SUPPLIER_SEEDS_VERSION = 1;

// Prevents two concurrent seed calls (e.g. React StrictMode double-invoke).
// Resets after completion so a future call can re-seed if localStorage was cleared.
let _inProgress = false;

export const seederService = {
  // Inserts well-known Indian brand-name medicines (Pan D, Crocin 650, Gelusil MPS, etc.)
  // so pharmacists can search by the names they actually use. Runs for EVERY user — both
  // new and existing — once per BRAND_SEEDS_VERSION. Safe to run repeatedly: uses
  // INSERT OR IGNORE on stable IDs so it never creates duplicates.
  async seedBrandMedicinesIfNeeded() {
    try {
      const seeded = parseInt(localStorage.getItem(BRAND_SEEDS_KEY) || '0', 10);
      if (seeded >= BRAND_SEEDS_VERSION) return;

      const now = new Date().toISOString();
      const medicines = BRAND_MEDICINES.map((med) => ({
        ...med,
        is_active: 1,
        is_deleted: 0,
        is_from_master_db: 0,
        created_at: now,
        updated_at: now,
        // sync_status=1 so seeded reference data is not counted as "pending sync".
        // Every device seeds these independently; they don't need to be pushed.
        sync_status: 1,
      }));

      await medicineStorageAdapter.bulkInsertMedicines(medicines);
      localStorage.setItem(BRAND_SEEDS_KEY, String(BRAND_SEEDS_VERSION));
      console.info(`[Seeder] Seeded ${medicines.length} brand medicines`);
    } catch (err) {
      console.error('[Seeder] Brand seed failed:', err);
    }
  },

  // Seeds a "Cash / Local Purchase" sentinel supplier so pharmacists can record
  // cash purchases without needing a formal distributor account. Uses a fixed UUID
  // and INSERT OR IGNORE — safe to call on every launch, never creates duplicates.
  async seedDefaultSuppliersIfNeeded() {
    try {
      const seeded = parseInt(localStorage.getItem(SUPPLIER_SEEDS_KEY) || '0', 10);
      if (seeded >= SUPPLIER_SEEDS_VERSION) return;

      const now = new Date().toISOString();
      await db.run(
        `INSERT OR IGNORE INTO suppliers
          (id, name, contact_person, phone, email, gstin, drug_license_no,
           address, city, state, outstanding_amount, entity_type,
           is_active, is_deleted, created_at, updated_at, sync_status)
         VALUES (?, ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '', 0, 'distributor', 1, 0, ?, ?, 1)`,
        [CASH_SUPPLIER_ID, CASH_SUPPLIER_NAME, now, now],
      );
      localStorage.setItem(SUPPLIER_SEEDS_KEY, String(SUPPLIER_SEEDS_VERSION));
      console.info('[Seeder] Seeded default suppliers');
    } catch (err) {
      console.error('[Seeder] Supplier seed failed:', err);
    }
  },

  async seedMedicinesIfEmpty() {
    if (_inProgress) return;
    _inProgress = true;

    try {
      const useNative = medicineStorageAdapter.isNative();
      // In localStorage mode, also re-seed if we have fewer medicines than the current limit
      // (handles cases where the limit was previously lower)
      if (!useNative) {
        const count = await medicineStorageAdapter.getMedicineCount();
        if (count >= LS_SEED_LIMIT) return;
      } else {
        const hasData = await medicineStorageAdapter.hasAnyMedicines();
        if (hasData) return;
      }

      const response = await fetch('/assets/medicines-master.json');
      if (!response.ok) throw new Error(`Failed to fetch master DB: ${response.status}`);

      const allMedicines = await response.json();

      const medicines = useNative ? allMedicines : allMedicines.slice(0, LS_SEED_LIMIT);

      for (let i = 0; i < medicines.length; i += BATCH_SIZE) {
        await medicineStorageAdapter.bulkInsertMedicines(medicines.slice(i, i + BATCH_SIZE));
      }

      console.info(`[Seeder] Seeded ${medicines.length} medicines (${useNative ? 'SQLite' : 'localStorage'})`);
    } catch (err) {
      console.error('[Seeder] Medicine seed failed:', err);
    } finally {
      _inProgress = false;
    }
  },
};
