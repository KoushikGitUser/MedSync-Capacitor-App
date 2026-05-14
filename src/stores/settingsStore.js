import { create } from 'zustand';

const useSettingsStore = create((set) => ({
  language: 'en',
  printerConfig: null,
  autoSyncEnabled: true,
  syncIntervalMinutes: 15,
  isLoaded: false,

  loadSettings: (settings) => set({ ...settings, isLoaded: true }),
  updateSetting: (key, value) => set({ [key]: value }),
  setLanguage: (lang) => set({ language: lang }),
  setPrinterConfig: (config) => set({ printerConfig: config }),
}));

export default useSettingsStore;
