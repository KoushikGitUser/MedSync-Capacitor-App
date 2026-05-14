import { create } from 'zustand';

const useWholesaleInvoiceStore = create((set) => ({
  // ── List state ──
  invoices: [],
  totalCount: 0,
  currentPage: 1,
  totalPages: 1,
  searchQuery: '',
  activeFilter: 'all',
  isLoading: false,

  setSearchQuery: (query) => set({ searchQuery: query, currentPage: 1 }),
  setActiveFilter: (filter) => set({ activeFilter: filter, currentPage: 1 }),
  setPage: (page) => set({ currentPage: page }),
  setInvoices: (invoices, totalCount, totalPages) => set({ invoices, totalCount, totalPages }),
  setLoading: (isLoading) => set({ isLoading }),

  // ── Form state ──
  partyId: null,
  partyName: '',
  partyState: '',
  partyStateCode: '',
  invoiceDate: new Date().toISOString().split('T')[0],
  paymentMode: 'credit',
  ewayBillNo: '',
  lineItems: [],
  notes: '',
  isSaving: false,

  setParty: (id, name, state, stateCode) =>
    set({ partyId: id, partyName: name, partyState: state || '', partyStateCode: stateCode || '' }),
  setInvoiceDate: (invoiceDate) => set({ invoiceDate }),
  setPaymentMode: (paymentMode) => set({ paymentMode }),
  setEwayBillNo: (ewayBillNo) => set({ ewayBillNo }),
  setNotes: (notes) => set({ notes }),
  setSaving: (isSaving) => set({ isSaving }),

  addLineItem: (item) => set((s) => ({ lineItems: [...s.lineItems, item] })),
  updateLineItem: (index, fields) =>
    set((s) => ({
      lineItems: s.lineItems.map((item, i) => (i === index ? { ...item, ...fields } : item)),
    })),
  removeLineItem: (index) =>
    set((s) => ({ lineItems: s.lineItems.filter((_, i) => i !== index) })),

  resetForm: () =>
    set({
      partyId: null,
      partyName: '',
      partyState: '',
      partyStateCode: '',
      invoiceDate: new Date().toISOString().split('T')[0],
      paymentMode: 'credit',
      ewayBillNo: '',
      lineItems: [],
      notes: '',
      isSaving: false,
    }),

  resetList: () =>
    set({
      invoices: [],
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
      searchQuery: '',
      activeFilter: 'all',
      isLoading: false,
    }),
}));

export default useWholesaleInvoiceStore;
