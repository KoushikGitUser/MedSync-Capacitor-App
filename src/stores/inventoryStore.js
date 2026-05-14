import { create } from 'zustand';

const useInventoryStore = create((set) => ({
  // List state
  medicines: [],
  totalCount: 0,
  currentPage: 1,
  totalPages: 1,
  searchQuery: '',
  activeFilter: 'all',
  isLoading: false,

  // Summary state
  summary: null,
  isSummaryLoading: false,

  // List actions
  setSearchQuery: (query) => set({ searchQuery: query, currentPage: 1 }),
  setActiveFilter: (filter) => set({ activeFilter: filter, currentPage: 1 }),
  setPage: (page) => set({ currentPage: page }),
  setMedicines: (medicines, totalCount, totalPages) =>
    set({ medicines, totalCount, totalPages }),
  setLoading: (isLoading) => set({ isLoading }),

  // Summary actions
  setSummary: (summary) => set({ summary }),
  setSummaryLoading: (isSummaryLoading) => set({ isSummaryLoading }),

  // Reset
  reset: () =>
    set({
      medicines: [],
      totalCount: 0,
      currentPage: 1,
      totalPages: 1,
      searchQuery: '',
      activeFilter: 'all',
      isLoading: false,
      summary: null,
      isSummaryLoading: false,
    }),
}));

export default useInventoryStore;
