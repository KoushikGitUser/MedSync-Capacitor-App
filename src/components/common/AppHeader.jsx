import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import useAuthStore from '@/stores/authStore';
import usePharmacyStore from '@/stores/pharmacyStore';
import useSyncStore from '@/stores/syncStore';
import authService from '@/services/auth.service';
import ConfirmDialog from './ConfirmDialog';
import NetworkStatus from './NetworkStatus';

export default function AppHeader() {
  const { t } = useTranslation();
  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const isSyncing = useSyncStore((s) => s.isSyncing);
  const logout = useAuthStore((s) => s.logout);
  const clearPharmacy = usePharmacyStore((s) => s.clearPharmacy);

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const handleLogout = async () => {
    await authService.clearSession();
    logout();
    clearPharmacy();
  };

  return (
    <>
      <header className="sticky top-0 z-50 bg-primary text-white px-4 py-3 flex items-center justify-between shadow-md flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-lg font-semibold truncate">
            {pharmacy?.name || 'MedSync Pro'}
          </h1>
          {pharmacy?.entity_type && (
            <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-white/20 text-white/90">
              {pharmacy.entity_type === 'both' ? 'R + W' : pharmacy.entity_type}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {/* Single sync status dot: spinning=syncing, yellow=pending, green=all synced */}
          {isSyncing ? (
            <svg className="w-3.5 h-3.5 text-white/80 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : (
            <span
              className={`w-2 h-2 rounded-full ${pendingCount > 0 ? 'bg-warning animate-pulse' : 'bg-success'}`}
              title={pendingCount > 0 ? `${pendingCount} pending` : 'Synced'}
            />
          )}
          <NetworkStatus />
          {/* Logout button */}
          <button
            onClick={() => setShowLogoutConfirm(true)}
            className="text-white/80 hover:text-white p-1"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
              />
            </svg>
          </button>
        </div>
      </header>

      <ConfirmDialog
        isOpen={showLogoutConfirm}
        title={t('auth.logout')}
        message={t('auth.logoutConfirm')}
        confirmLabel={t('auth.logout')}
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutConfirm(false)}
        variant="danger"
      />
    </>
  );
}
