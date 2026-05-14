import { supplierStorageAdapter } from './supplier-storage-adapter';
import { syncService } from './sync.service';
import { generateUUID } from '@/utils/uuid';
import { nowISO } from '@/utils/date';
import { SUPPLIER_PAGE_SIZE } from '@/constants/purchase-options';

const supplierService = {
  async searchSuppliers(query = '', { page = 1 } = {}) {
    const { suppliers, totalCount } = await supplierStorageAdapter.searchSuppliers(query, {
      page,
      limit: SUPPLIER_PAGE_SIZE,
    });
    const totalPages = Math.max(1, Math.ceil(totalCount / SUPPLIER_PAGE_SIZE));
    return { suppliers, totalCount, totalPages };
  },

  async getSupplierDetail(id) {
    return supplierStorageAdapter.getSupplierById(id);
  },

  async createSupplier(formData) {
    const now = nowISO();
    const ocrTemplate = formData.ocr_template
      ? JSON.stringify(formData.ocr_template)
      : null;
    const openingBalance = Math.round((parseFloat(formData.opening_balance) || 0) * 100);
    const data = {
      id: generateUUID(),
      name: formData.name.trim(),
      contact_person: formData.contact_person?.trim() || null,
      phone: formData.phone?.trim() || null,
      email: formData.email?.trim() || null,
      gstin: formData.gstin?.trim() || null,
      drug_license_no: formData.drug_license_no?.trim() || null,
      address: formData.address?.trim() || null,
      city: formData.city?.trim() || null,
      state: formData.state || null,
      opening_balance: openingBalance,
      outstanding_amount: openingBalance,  // seed outstanding with opening balance
      entity_type: formData.entity_type || 'distributor',
      ocr_template: ocrTemplate,
      is_active: 1,
      is_deleted: 0,
      created_at: now,
      updated_at: now,
      sync_status: 0,
    };
    await supplierStorageAdapter.createSupplier(data);
    syncService.enqueue('suppliers', data.id, 'insert', data).catch(() => {});
    return data;
  },

  async updateSupplier(id, formData) {
    const now = nowISO();
    const newOpeningBalance = Math.round((parseFloat(formData.opening_balance) || 0) * 100);

    // Adjust outstanding_amount by the delta when opening_balance changes
    const current = await supplierStorageAdapter.getSupplierById(id);
    if (!current) throw new Error(`Supplier ${id} not found`);
    const oldOpeningBalance = current.opening_balance || 0;
    const delta = newOpeningBalance - oldOpeningBalance;

    const fields = {
      name: formData.name.trim(),
      contact_person: formData.contact_person?.trim() || null,
      phone: formData.phone?.trim() || null,
      email: formData.email?.trim() || null,
      gstin: formData.gstin?.trim() || null,
      drug_license_no: formData.drug_license_no?.trim() || null,
      address: formData.address?.trim() || null,
      city: formData.city?.trim() || null,
      state: formData.state || null,
      entity_type: formData.entity_type || 'distributor',
      ocr_template: formData.ocr_template ? JSON.stringify(formData.ocr_template) : null,
      opening_balance: newOpeningBalance,
      updated_at: now,
      sync_status: 0,
    };
    await supplierStorageAdapter.updateSupplier(id, fields);
    if (delta !== 0) {
      await supplierStorageAdapter.updateOutstanding(id, delta);
    }
    syncService.enqueue('suppliers', id, 'update', { id, ...fields }).catch(() => {});
    return { id, ...fields };
  },

  async deleteSupplier(id) {
    await supplierStorageAdapter.deleteSupplier(id);
    syncService.enqueue('suppliers', id, 'delete', { id }).catch(() => {});
  },

  async getAllActiveSuppliers() {
    return supplierStorageAdapter.getAllActiveSuppliers();
  },
};

export default supplierService;
