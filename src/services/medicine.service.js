import { medicineStorageAdapter } from './medicine-storage-adapter';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';
import { nowISO } from '@/utils/date';
import { generateSeedData } from '@/data/medicine-seed-data';
import { DEFAULT_PAGE_SIZE } from '@/constants/medicine-options';
import SYNONYMS from '@/data/medicine-synonyms.json';

const medicineService = {
  async searchMedicines(query = '', { filter = 'all', page = 1 } = {}) {
    let synonymMatch = null;

    if (query && query.trim().length >= 2) {
      const key = query.trim().toLowerCase();
      const generic = SYNONYMS[key];

      if (generic) {
        const isMultiWord = key.includes(' ');

        if (isMultiWord) {
          // Multi-word brand names like "pan d", "zerodol sp" — FTS prefix rules produce
          // false positives (e.g. "pan* d*" matches "dolospan dp"), so always substitute
          // the generic term directly.
          const synResult = await medicineStorageAdapter.searchMedicines(generic, { filter, page, limit: DEFAULT_PAGE_SIZE });
          const totalPages = Math.max(1, Math.ceil(synResult.totalCount / DEFAULT_PAGE_SIZE));
          return { medicines: synResult.medicines, totalCount: synResult.totalCount, totalPages, synonymMatch: generic };
        }

        // Single-word brand names like "crocin" — try direct search first because the
        // brand may exist in the DB by name. Only fall back to the generic if nothing found.
        const direct = await medicineStorageAdapter.searchMedicines(query, { filter, page, limit: DEFAULT_PAGE_SIZE });
        if (direct.medicines.length > 0) {
          const totalPages = Math.max(1, Math.ceil(direct.totalCount / DEFAULT_PAGE_SIZE));
          return { medicines: direct.medicines, totalCount: direct.totalCount, totalPages, synonymMatch: null };
        }

        // 0 direct results → use synonym generic term
        const synResult = await medicineStorageAdapter.searchMedicines(generic, { filter, page, limit: DEFAULT_PAGE_SIZE });
        const totalPages = Math.max(1, Math.ceil(synResult.totalCount / DEFAULT_PAGE_SIZE));
        return { medicines: synResult.medicines, totalCount: synResult.totalCount, totalPages, synonymMatch: generic };
      }
    }

    const { medicines, totalCount } = await medicineStorageAdapter.searchMedicines(query, {
      filter,
      page,
      limit: DEFAULT_PAGE_SIZE,
    });

    const totalPages = Math.max(1, Math.ceil(totalCount / DEFAULT_PAGE_SIZE));
    return { medicines, totalCount, totalPages, synonymMatch };
  },

  async getMedicineDetail(id) {
    const medicine = await medicineStorageAdapter.getMedicineWithStock(id);
    if (!medicine) return null;

    const batches = await medicineStorageAdapter.getBatchesByMedicine(id);

    const activeBatches = batches.filter((b) => b.is_active);
    const totalStock = activeBatches.reduce((sum, b) => sum + (b.stock_qty || 0), 0);
    const batchCount = activeBatches.length;
    const totalPurchase = activeBatches.reduce((sum, b) => sum + (b.purchase_rate || 0), 0);
    const avgPurchasePrice = batchCount > 0 ? Math.round(totalPurchase / batchCount) : 0;
    const withStock = activeBatches.filter((b) => b.stock_qty > 0);
    const nearestExpiry = withStock.length
      ? withStock.reduce((min, b) => (!min || b.expiry_date < min ? b.expiry_date : min), null)
      : null;

    return {
      medicine,
      batches,
      stockSummary: { totalStock, batchCount, avgPurchasePrice, nearestExpiry },
    };
  },

  async createMedicine(formData) {
    const now = nowISO();
    const data = {
      id: generateUUID(),
      name: formData.name.trim(),
      generic_name: formData.generic_name?.trim() || null,
      manufacturer: formData.manufacturer?.trim() || null,
      composition: formData.composition?.trim() || null,
      hsn_code: formData.hsn_code || '3004',
      gst_percent: formData.gst_percent ?? 12,
      schedule_type: formData.schedule_type || 'NONE',
      category: formData.category || 'tablet',
      unit: formData.unit || 'strip',
      pack_size: formData.pack_size || 10,
      barcode: formData.barcode?.trim() || null,
      is_active: 1,
      is_deleted: 0,
      is_from_master_db: 0,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };
    await medicineStorageAdapter.createMedicine(data);
    syncService.enqueue('medicines', data.id, 'insert', data).catch(() => {});
    return data;
  },

  async updateMedicine(id, formData) {
    const now = nowISO();
    const fields = {
      name: formData.name.trim(),
      generic_name: formData.generic_name?.trim() || null,
      manufacturer: formData.manufacturer?.trim() || null,
      composition: formData.composition?.trim() || null,
      hsn_code: formData.hsn_code || '3004',
      gst_percent: formData.gst_percent ?? 12,
      schedule_type: formData.schedule_type || 'NONE',
      category: formData.category || 'tablet',
      unit: formData.unit || 'strip',
      pack_size: formData.pack_size || 10,
      barcode: formData.barcode?.trim() || null,
      updated_at: now,
      sync_status: 0,
    };
    await medicineStorageAdapter.updateMedicine(id, fields);
    syncService.enqueue('medicines', id, 'update', { id, ...fields }).catch(() => {});
    return { id, ...fields };
  },

  async deleteMedicine(id) {
    await medicineStorageAdapter.deleteMedicine(id);
    syncService.enqueue('medicines', id, 'delete', { id }).catch(() => {});
  },

  async addBatch(medicineId, batchData) {
    const now = nowISO();
    const data = {
      id: generateUUID(),
      medicine_id: medicineId,
      batch_no: batchData.batch_no.trim(),
      mfg_date: batchData.mfg_date || null,
      expiry_date: batchData.expiry_date,
      mrp: batchData.mrp,
      purchase_rate: batchData.purchase_rate,
      selling_rate: batchData.selling_rate,
      stock_qty: batchData.stock_qty || 0,
      initial_qty: batchData.stock_qty || 0,
      is_active: 1,
      is_deleted: 0,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };
    await medicineStorageAdapter.createBatch(data);
    // Lazy-push: the batch has a FK to medicines.id on the server. If the parent
    // medicine has never been pushed (e.g. a brand-seeded or master-DB row that
    // the user is now actually transacting on), enqueue it first so the batch's
    // FK resolves on the server side.
    try {
      const parent = await medicineStorageAdapter.getMedicineById(medicineId);
      if (parent && parent.sync_status === 0) {
        syncService.enqueue('medicines', parent.id, 'insert', parent).catch(() => {});
      }
    } catch { /* best-effort */ }
    syncService.enqueue('medicine_batches', data.id, 'insert', data).catch(() => {});
    return data;
  },

  async updateBatch(batchId, batchData) {
    const now = nowISO();
    const fields = {
      batch_no: batchData.batch_no.trim(),
      mfg_date: batchData.mfg_date || null,
      expiry_date: batchData.expiry_date,
      mrp: batchData.mrp,
      purchase_rate: batchData.purchase_rate,
      selling_rate: batchData.selling_rate,
      stock_qty: batchData.stock_qty,
      updated_at: now,
      sync_status: 0,
    };
    await medicineStorageAdapter.updateBatch(batchId, fields);
    syncService.enqueue('medicine_batches', batchId, 'update', { id: batchId, ...fields }).catch(() => {});
    return { id: batchId, ...fields };
  },

  async deleteBatch(batchId) {
    await medicineStorageAdapter.deleteBatch(batchId);
    syncService.enqueue('medicine_batches', batchId, 'delete', { id: batchId }).catch(() => {});
  },

  async seedSampleData() {
    const hasData = await medicineStorageAdapter.hasAnyMedicines();
    if (hasData) return { alreadySeeded: true, medicineCount: 0, batchCount: 0 };

    const { medicines, batches } = generateSeedData();
    await medicineStorageAdapter.bulkInsertMedicines(medicines);
    await medicineStorageAdapter.bulkInsertBatches(batches);
    return { alreadySeeded: false, medicineCount: medicines.length, batchCount: batches.length };
  },

  async seedFromMasterDB(onProgress) {
    const hasData = await medicineStorageAdapter.hasAnyMedicines();
    if (hasData) return { alreadySeeded: true, medicineCount: 0 };

    const response = await fetch('/assets/medicines-master.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const allMedicines = await response.json();

    const total = allMedicines.length;
    const now = new Date().toISOString();
    for (const med of allMedicines) {
      med.created_at = now;
      med.updated_at = now;
    }

    const BATCH_SIZE = 500;
    let loaded = 0;
    for (let i = 0; i < total; i += BATCH_SIZE) {
      await medicineStorageAdapter.bulkInsertMedicines(allMedicines.slice(i, i + BATCH_SIZE));
      loaded += Math.min(BATCH_SIZE, total - i);
      if (typeof onProgress === 'function') onProgress(loaded, total);
      await new Promise((r) => setTimeout(r, 0)); // yield to let React re-render progress bar
    }

    return { alreadySeeded: false, medicineCount: loaded };
  },

  async reseedSampleData() {
    await medicineStorageAdapter.clearAllMedicineData();
    const { medicines, batches } = generateSeedData();
    await medicineStorageAdapter.bulkInsertMedicines(medicines);
    await medicineStorageAdapter.bulkInsertBatches(batches);
    return { medicineCount: medicines.length, batchCount: batches.length };
  },

  async addDemoStock() {
    const { medicines, batches } = generateSeedData();
    // INSERT OR IGNORE — keeps existing medicines, adds only missing ones
    await medicineStorageAdapter.bulkInsertMedicines(medicines);
    await medicineStorageAdapter.bulkInsertBatches(batches);
    return { medicineCount: medicines.length, batchCount: batches.length };
  },

  async hasAnyMedicines() {
    return medicineStorageAdapter.hasAnyMedicines();
  },
};

export default medicineService;
