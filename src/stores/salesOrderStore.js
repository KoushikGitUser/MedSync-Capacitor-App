import { create } from 'zustand';

const useSalesOrderStore = create((set) => ({
  // Form state
  partyId: '',
  partyName: '',
  partyState: '',
  partyStateCode: '',
  orderDate: new Date().toISOString().slice(0, 10),
  expectedDelivery: '',
  salesmanId: '',
  lineItems: [],
  notes: '',
  isSaving: false,

  // List state
  orders: [],
  totalCount: 0,
  totalPages: 1,
  currentPage: 1,
  searchQuery: '',
  activeFilter: 'all',
  isLoading: false,

  setParty: (id, name, state, stateCode) => set({ partyId: id, partyName: name, partyState: state || '', partyStateCode: stateCode || '' }),
  setOrderDate: (d) => set({ orderDate: d }),
  setExpectedDelivery: (d) => set({ expectedDelivery: d }),
  setSalesmanId: (id) => set({ salesmanId: id }),
  setNotes: (n) => set({ notes: n }),
  setSaving: (v) => set({ isSaving: v }),

  addLineItem: (item) => set((s) => ({ lineItems: [...s.lineItems, item] })),
  updateLineItem: (index, updates) =>
    set((s) => ({
      lineItems: s.lineItems.map((item, i) => (i === index ? { ...item, ...updates } : item)),
    })),
  removeLineItem: (index) =>
    set((s) => ({ lineItems: s.lineItems.filter((_, i) => i !== index) })),

  resetForm: () =>
    set({
      partyId: '',
      partyName: '',
      partyState: '',
      partyStateCode: '',
      orderDate: new Date().toISOString().slice(0, 10),
      expectedDelivery: '',
      salesmanId: '',
      lineItems: [],
      notes: '',
      isSaving: false,
    }),

  setOrders: (orders, totalCount, totalPages) => set({ orders, totalCount, totalPages }),
  setCurrentPage: (p) => set({ currentPage: p }),
  setSearchQuery: (q) => set({ searchQuery: q }),
  setActiveFilter: (f) => set({ activeFilter: f }),
  setListLoading: (v) => set({ isLoading: v }),
}));

export default useSalesOrderStore;
