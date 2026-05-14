import { create } from 'zustand';

const useSyncStore = create((set) => ({
  pendingCount: 0,
  failedCount: 0,
  lastSyncAt: null,
  isSyncing: false,
  isOnline: true,
  apiConfigured: false,

  setPendingCount: (count) => set({ pendingCount: count }),
  setFailedCount: (count) => set({ failedCount: count }),
  setSyncing: (value) => set({ isSyncing: value }),
  setLastSyncAt: (timestamp) => set({ lastSyncAt: timestamp }),
  setOnline: (value) => set({ isOnline: value }),
  setApiConfigured: (value) => set({ apiConfigured: value }),
}));

export default useSyncStore;
