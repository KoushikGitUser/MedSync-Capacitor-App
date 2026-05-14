import { useSyncExternalStore, useCallback } from 'react';

const KEY = 'medsync:dashboard_prefs';
const EVENT = 'medsync:prefs-changed';

export const PREFS_DEFAULTS = {
  showCharts: true,
  comparisonPeriod: 'yesterday', // 'yesterday' | 'last_week' | 'last_month'
  topItemsCount: 5,              // 3 | 5 | 10
  chartPeriod: 7,                // 7 | 14 | 30
};

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...PREFS_DEFAULTS, ...JSON.parse(raw) } : { ...PREFS_DEFAULTS };
  } catch {
    return { ...PREFS_DEFAULTS };
  }
}

// Snapshot cache: useSyncExternalStore requires referential stability
// when the underlying data hasn't changed.
let cachedJson = '';
let cachedPrefs = PREFS_DEFAULTS;

function getSnapshot() {
  const raw = localStorage.getItem(KEY) || '';
  if (raw !== cachedJson) {
    cachedJson = raw;
    cachedPrefs = read();
  }
  return cachedPrefs;
}

function subscribe(callback) {
  // Cross-tab: 'storage' fires when another tab writes
  window.addEventListener('storage', callback);
  // Same-tab: custom event fired by update()
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(EVENT, callback);
  };
}

export default function useDashboardPrefs() {
  const prefs = useSyncExternalStore(subscribe, getSnapshot);

  const update = useCallback((key, value) => {
    const current = read();
    const next = { ...current, [key]: value };
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
    // Notify all same-tab subscribers
    window.dispatchEvent(new Event(EVENT));
  }, []);

  return { ...prefs, update };
}
