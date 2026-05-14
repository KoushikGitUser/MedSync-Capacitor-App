import { salesmanStorageAdapter } from './salesman-storage-adapter';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';

export const salesmanService = {
  async getAllSalesmen(options) {
    return salesmanStorageAdapter.getAllSalesmen(options);
  },

  async getSalesmanById(id) {
    return salesmanStorageAdapter.getSalesmanById(id);
  },

  async saveSalesman(data, existingId) {
    const now = new Date().toISOString();
    const salesman = {
      id: existingId || generateUUID(),
      name: data.name,
      phone: data.phone || null,
      email: data.email || null,
      target_amount: data.targetAmount || 0,
      is_active: 1,
      created_at: existingId ? undefined : now,
      updated_at: now,
      sync_status: 0,
    };
    if (!existingId) salesman.created_at = now;
    await salesmanStorageAdapter.saveSalesman(salesman);
    syncService.enqueue('salesmen', salesman.id, existingId ? 'update' : 'insert', salesman).catch(() => {});
    return salesman;
  },

  async deleteSalesman(id) {
    const result = await salesmanStorageAdapter.deleteSalesman(id);
    syncService.enqueue('salesmen', id, 'delete', { id }).catch(() => {});
    return result;
  },

  async getAllBeats(options) {
    return salesmanStorageAdapter.getAllBeats(options);
  },

  async saveBeat(data, existingId) {
    const now = new Date().toISOString();
    const beat = {
      id: existingId || generateUUID(),
      name: data.name,
      salesman_id: data.salesmanId || null,
      day_of_week: data.dayOfWeek !== undefined ? data.dayOfWeek : null,
      area: data.area || null,
      is_active: 1,
      created_at: existingId ? undefined : now,
      updated_at: now,
      sync_status: 0,
    };
    if (!existingId) beat.created_at = now;
    await salesmanStorageAdapter.saveBeat(beat);
    syncService.enqueue('beats', beat.id, existingId ? 'update' : 'insert', beat).catch(() => {});
    return beat;
  },

  async deleteBeat(id) {
    const result = await salesmanStorageAdapter.deleteBeat(id);
    syncService.enqueue('beats', id, 'delete', { id }).catch(() => {});
    return result;
  },
};

export default salesmanService;
