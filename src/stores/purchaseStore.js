import { create } from 'zustand';

const usePurchaseStore = create((set) => ({
  // ── List state ──
  purchases: [],
  totalCount: 0,
  currentPage: 1,
  totalPages: 1,
  searchQuery: '',
  activeFilter: 'all',
  isLoading: false,

  // List actions
  setSearchQuery: (query) => set({ searchQuery: query, currentPage: 1 }),
  setActiveFilter: (filter) => set({ activeFilter: filter, currentPage: 1 }),
  setPage: (page) => set({ currentPage: page }),
  setPurchases: (purchases, totalCount, totalPages) =>
    set({ purchases, totalCount, totalPages }),
  setLoading: (isLoading) => set({ isLoading }),

  // ── Form state ──
  supplierId: null,
  supplierName: '',
  supplierState: '',
  invoiceNo: '',
  invoiceDate: new Date().toISOString().split('T')[0],
  lineItems: [],
  paymentAmount: 0,
  paymentMode: 'cash',
  notes: '',
  isSaving: false,
  linkedPoId: null,
  linkedPoNumber: '',
  billDiscountType: 'percent', // 'percent' | 'flat'
  billDiscountValue: 0,        // percent: 0-100 | flat: rupees
  isOpeningStock: false,

  // Form actions
  setSupplier: (id, name, state) => set({ supplierId: id, supplierName: name, supplierState: state || '' }),
  setLinkedPo: (id, number) => set({ linkedPoId: id, linkedPoNumber: number }),
  setInvoiceNo: (invoiceNo) => set({ invoiceNo }),
  setInvoiceDate: (invoiceDate) => set({ invoiceDate }),
  addLineItem: (item) => set((s) => ({ lineItems: [...s.lineItems, item] })),
  updateLineItem: (index, fields) =>
    set((s) => ({
      lineItems: s.lineItems.map((item, i) => (i === index ? { ...item, ...fields } : item)),
    })),
  removeLineItem: (index) =>
    set((s) => ({
      lineItems: s.lineItems.filter((_, i) => i !== index),
    })),
  setPaymentAmount: (paymentAmount) => set({ paymentAmount }),
  setPaymentMode: (paymentMode) => set({ paymentMode }),
  setNotes: (notes) => set({ notes }),
  setSaving: (isSaving) => set({ isSaving }),
  setBillDiscount: (type, value) => set({ billDiscountType: type, billDiscountValue: value }),
  setIsOpeningStock: (flag) => set({ isOpeningStock: flag }),

  // Reset
  resetForm: () =>
    set({
      supplierId: null,
      supplierName: '',
      supplierState: '',
      invoiceNo: '',
      invoiceDate: new Date().toISOString().split('T')[0],
      lineItems: [],
      paymentAmount: 0,
      paymentMode: 'cash',
      notes: '',
      isSaving: false,
      linkedPoId: null,
      linkedPoNumber: '',
      billDiscountType: 'percent',
      billDiscountValue: 0,
      isOpeningStock: false,
    }),
  resetList: () =>
    set({
      purchases: [],
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
      searchQuery: '',
      activeFilter: 'all',
      isLoading: false,
    }),
}));

export default usePurchaseStore;
