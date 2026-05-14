import { create } from 'zustand';

const useMedicineStore = create((set) => ({
  // List state
  medicines: [],
  totalCount: 0,
  currentPage: 1,
  totalPages: 1,
  searchQuery: '',
  activeFilter: 'all',
  isLoading: false,

  // Detail state
  selectedMedicine: null,
  selectedBatches: [],
  stockSummary: null,

  // Seeder state
  isSeeded: false,

  // List actions
  setSearchQuery: (query) => set({ searchQuery: query, currentPage: 1 }),
  setActiveFilter: (filter) => set({ activeFilter: filter, currentPage: 1 }),
  setPage: (page) => set({ currentPage: page }),
  setMedicines: (medicines, totalCount, totalPages) =>
    set({ medicines, totalCount, totalPages }),
  setLoading: (isLoading) => set({ isLoading }),

  // Detail actions
  setSelectedMedicine: (medicine, batches, stockSummary) =>
    set({ selectedMedicine: medicine, selectedBatches: batches, stockSummary }),
  clearSelectedMedicine: () =>
    set({ selectedMedicine: null, selectedBatches: [], stockSummary: null }),

  // Seeder actions
  setSeeded: (isSeeded) => set({ isSeeded }),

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
      selectedMedicine: null,
      selectedBatches: [],
      stockSummary: null,
      isSeeded: false,
    }),
}));

export default useMedicineStore;
