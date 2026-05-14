import { useState } from 'react';

export function useViewPreference(pageKey, defaultView = 'card') {
  const key = `medsync:view:${pageKey}`;
  const [view, setViewState] = useState(() => {
    try { return localStorage.getItem(key) || defaultView; } catch { return defaultView; }
  });
  const setView = (v) => {
    setViewState(v);
    try { localStorage.setItem(key, v); } catch {}
  };
  return [view, setView];
}
