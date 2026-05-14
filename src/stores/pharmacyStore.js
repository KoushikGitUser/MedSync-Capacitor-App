import { create } from 'zustand';

const usePharmacyStore = create((set) => ({
  pharmacy: null,
  isLoaded: false,

  loadPharmacy: (data) => set({ pharmacy: data, isLoaded: true }),
  updatePharmacy: (fields) =>
    set((state) => ({
      pharmacy: state.pharmacy ? { ...state.pharmacy, ...fields } : null,
    })),
  clearPharmacy: () => set({ pharmacy: null, isLoaded: false }),
}));

export default usePharmacyStore;
