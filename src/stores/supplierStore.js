import { create } from 'zustand';

const useSupplierStore = create((set) => ({
  // List state
  suppliers: [],
  totalCount: 0,
  currentPage: 1,
  totalPages: 1,
  searchQuery: '',
  isLoading: false,

  // Detail state
  selectedSupplier: null,

  // List actions
  setSearchQuery: (query) => set({ searchQuery: query, currentPage: 1 }),
  setPage: (page) => set({ currentPage: page }),
  setSuppliers: (suppliers, totalCount, totalPages) =>
    set({ suppliers, totalCount, totalPages }),
  setLoading: (isLoading) => set({ isLoading }),

  // Detail actions
  setSelectedSupplier: (supplier) => set({ selectedSupplier: supplier }),
  clearSelectedSupplier: () => set({ selectedSupplier: null }),

  // Reset
  reset: () =>
    set({
      suppliers: [],
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
      searchQuery: '',
      isLoading: false,
      selectedSupplier: null,
    }),
}));

export default useSupplierStore;
