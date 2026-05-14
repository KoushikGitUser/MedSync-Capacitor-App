import { partyStorageAdapter } from './party-storage-adapter';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';
import { nowISO } from '@/utils/date';

const PARTY_PAGE_SIZE = 20;

const partyService = {
  async searchParties(query = '', { page = 1 } = {}) {
    const { parties, totalCount } = await partyStorageAdapter.searchParties(query, {
      page,
      limit: PARTY_PAGE_SIZE,
    });
    const totalPages = Math.max(1, Math.ceil(totalCount / PARTY_PAGE_SIZE));
    return { parties, totalCount, totalPages };
  },

  async getAllActiveParties() {
    return partyStorageAdapter.getAllActiveParties();
  },

  async getPartyById(id) {
    return partyStorageAdapter.getPartyById(id);
  },

  async createParty(data) {
    const now = nowISO();
    const party = {
      id: generateUUID(),
      name: data.name.trim(),
      contact_person: data.contactPerson?.trim() || null,
      phone: data.phone?.trim() || null,
      email: data.email?.trim() || null,
      drug_license_no: data.drugLicenseNo.trim(),
      gstin: data.gstin?.trim().toUpperCase() || null,
      state: data.state?.trim() || null,
      state_code: data.stateCode?.trim() || null,
      address: data.address?.trim() || null,
      city: data.city?.trim() || null,
      pincode: data.pincode?.trim() || null,
      category: data.category || 'B',
      credit_limit: data.creditLimit || 0,
      credit_days: data.creditDays || 30,
      salesman_id: data.salesmanId || null,
      beat_id: data.beatId || null,
      outstanding_amount: 0,
      is_active: 1,
      is_deleted: 0,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };
    await partyStorageAdapter.createParty(party);
    syncService.enqueue('parties', party.id, 'insert', party).catch(() => {});
    return party;
  },

  async updateParty(id, data) {
    const now = nowISO();
    const fields = {
      name: data.name.trim(),
      contact_person: data.contactPerson?.trim() || null,
      phone: data.phone?.trim() || null,
      email: data.email?.trim() || null,
      drug_license_no: data.drugLicenseNo.trim(),
      gstin: data.gstin?.trim().toUpperCase() || null,
      state: data.state?.trim() || null,
      state_code: data.stateCode?.trim() || null,
      address: data.address?.trim() || null,
      city: data.city?.trim() || null,
      pincode: data.pincode?.trim() || null,
      category: data.category || 'B',
      credit_limit: data.creditLimit || 0,
      credit_days: data.creditDays || 30,
      salesman_id: data.salesmanId || null,
      beat_id: data.beatId || null,
      updated_at: now,
      sync_status: 0,
    };
    await partyStorageAdapter.updateParty(id, fields);
    syncService.enqueue('parties', id, 'update', { id, ...fields }).catch(() => {});
    return { id, ...fields };
  },

  async deleteParty(id) {
    await partyStorageAdapter.deleteParty(id);
    syncService.enqueue('parties', id, 'delete', { id }).catch(() => {});
  },

  async getWholesaleDashboardStats() {
    return partyStorageAdapter.getWholesaleDashboardStats();
  },

  async getOutstandingAging() {
    return partyStorageAdapter.getOutstandingAging();
  },

  async getCollectionsVsInvoicing() {
    return partyStorageAdapter.getCollectionsVsInvoicing();
  },

  async getSalesmanPerformanceMTD() {
    return partyStorageAdapter.getSalesmanPerformanceMTD();
  },

  async getPartyWeeklyTrend() {
    return partyStorageAdapter.getPartyWeeklyTrend();
  },
};

export default partyService;
