import { schemeStorageAdapter } from './scheme-storage-adapter';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';

export const schemeService = {
  async getAllSchemes(options) {
    return schemeStorageAdapter.getAllSchemes(options);
  },

  async getSchemeById(id) {
    return schemeStorageAdapter.getSchemeById(id);
  },

  async saveScheme(data, existingId) {
    const now = new Date().toISOString();
    const scheme = {
      id: existingId || generateUUID(),
      name: data.name,
      type: data.type || 'free_qty', // 'free_qty' | 'discount'
      scope: data.scope || 'medicine', // 'medicine' | 'manufacturer' | 'category' | 'all'
      medicine_id: data.medicineId || null,
      manufacturer: data.manufacturer || null,
      category: data.category || null,
      party_category: data.partyCategory || null,
      min_qty: data.minQty || 0,
      free_qty: data.freeQty || 0,
      discount_percent: data.discountPercent || 0,
      valid_from: data.validFrom,
      valid_to: data.validTo,
      is_active: 1,
      created_at: existingId ? undefined : now,
      updated_at: now,
      sync_status: 0,
    };
    if (!existingId) scheme.created_at = now;
    await schemeStorageAdapter.saveScheme(scheme);
    syncService.enqueue('schemes', scheme.id, existingId ? 'update' : 'insert', scheme).catch(() => {});
    return scheme;
  },

  async deleteScheme(id) {
    const result = await schemeStorageAdapter.deleteScheme(id);
    syncService.enqueue('schemes', id, 'delete', { id }).catch(() => {});
    return result;
  },

  /**
   * Find applicable scheme for a medicine/party combination.
   * Returns the best match (free_qty preferred over discount).
   */
  async findSchemeForItem({ medicineId, manufacturer, category, partyCategory, qty }) {
    const schemes = await schemeStorageAdapter.findActiveSchemes({
      medicineId, manufacturer, category, partyCategory,
    });

    // Filter by min_qty
    const applicable = schemes.filter((s) => qty >= s.min_qty);
    if (applicable.length === 0) return null;

    // Prefer free_qty schemes over discount schemes
    const freeQtyScheme = applicable.find((s) => s.type === 'free_qty' && s.free_qty > 0);
    if (freeQtyScheme) return freeQtyScheme;

    const discountScheme = applicable.find((s) => s.type === 'discount' && s.discount_percent > 0);
    return discountScheme || null;
  },
};

export default schemeService;
