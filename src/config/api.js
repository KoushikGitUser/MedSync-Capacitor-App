// Sync API configuration — baked in at build time via environment variables.
// Set VITE_API_URL to your VPS address (e.g. http://65.x.x.x:3000).
// Set VITE_API_SECRET to the same value as API_SECRET in medsync-server/.env.

export const API_URL = import.meta.env.VITE_API_URL || '';
export const API_SECRET = import.meta.env.VITE_API_SECRET || '';

/** Returns true when an API URL is configured. */
export function apiConfigured() {
  return !!API_URL;
}
