import { useEffect, useState, useMemo } from 'react';
import { RouterProvider } from 'react-router-dom';
import { ToastProvider } from '@/components/common/ToastProvider';
import PinSetupModal from '@/components/auth/PinSetupModal';
import ErrorBoundary from '@/components/common/ErrorBoundary';
import router from '@/router';
import { db } from '@/services/db';
import { initGeminiApiKey } from '@/hooks/useGeminiOcr';
import authService from '@/services/auth.service';
import { syncService } from '@/services/sync.service';
import { seederService } from '@/services/seeder.service';
import { deviceRegistrationService } from '@/services/device-registration.service';
import DeviceLimitPage from '@/pages/DeviceLimitPage';
import SubscriptionBlockPage from '@/pages/SubscriptionBlockPage';
import useAuthStore from '@/stores/authStore';
import usePharmacyStore from '@/stores/pharmacyStore';
import { SubscriptionContext } from '@/contexts/SubscriptionContext';
import '@/i18n';

export default function App() {
  const [blockedDevices, setBlockedDevices] = useState(null);
  const [subscriptionBlock, setSubscriptionBlock] = useState(null); // { status, expiredAt? }
  const [expiryWarningDays, setExpiryWarningDays] = useState(null);
  const login = useAuthStore((s) => s.login);
  const setInitialized = useAuthStore((s) => s.setInitialized);
  const setOnboarded = useAuthStore((s) => s.setOnboarded);
  const setLockout = useAuthStore((s) => s.setLockout);
  const setPinState = useAuthStore((s) => s.setPinState);
  const setLoginMode = useAuthStore((s) => s.setLoginMode);
  const setRememberedUser = useAuthStore((s) => s.setRememberedUser);
  const showPinSetup = useAuthStore((s) => s.showPinSetup);
  const loadPharmacy = usePharmacyStore((s) => s.loadPharmacy);

  useEffect(() => {
    async function bootstrap() {
      try {
        // Initialize SQLite (browser fallback is handled inside db.init)
        await db.init();
        await db.initializeSchema();
        // Load Gemini API key from SQLite into memory cache
        await initGeminiApiKey();
        // Seed master medicines on first launch — awaited so pages never open on empty data
        await seederService.seedMedicinesIfEmpty();
        // Seed well-known brand names (Pan D, Crocin 650, Gelusil…) for every user
        await seederService.seedBrandMedicinesIfNeeded();
        // Seed "Cash / Local Purchase" sentinel supplier for cash/local purchases
        await seederService.seedDefaultSuppliersIfNeeded();

        // Check if pharmacy exists (onboarding completed)
        const onboarded = await authService.isOnboarded();
        setOnboarded(onboarded);

        if (!onboarded) {
          // No pharmacy — user will be redirected to /onboarding
          return;
        }

        // Register this device with the backend (enforces per-pharmacy device limit)
        try {
          await deviceRegistrationService.register();
          const subInfo = deviceRegistrationService.getSubInfo();
          if (subInfo?.daysUntilExpiry !== null && subInfo?.daysUntilExpiry !== undefined && subInfo.daysUntilExpiry <= 14) {
            setExpiryWarningDays(subInfo.daysUntilExpiry);
          }
        } catch (regErr) {
          if (regErr.message === 'DEVICE_LIMIT_EXCEEDED') {
            setBlockedDevices(regErr.activeDevices ?? []);
            return;
          }
          if (regErr.message === 'SUBSCRIPTION_BLOCKED') {
            setSubscriptionBlock({ status: 'blocked' });
            return;
          }
          if (regErr.message === 'SUBSCRIPTION_EXPIRED') {
            setSubscriptionBlock({ status: 'expired', expiredAt: regErr.expiredAt });
            return;
          }
          if (regErr.message === 'SUBSCRIPTION_REQUIRED') {
            setSubscriptionBlock({ status: 'required' });
            return;
          }
          // Network / unknown error: allow offline use with existing local AI key
          console.warn('[App] Device registration skipped (offline?):', regErr.message);
        }

        // Restore lockout state
        const lockout = authService.checkLockout();
        if (lockout.locked) {
          setLockout(lockout.until);
        }

        // Check for remembered session
        const session = await authService.checkSession();
        if (session) {
          login(session.user);
          if (session.pharmacy) {
            loadPharmacy(session.pharmacy);
          }

          // Check PIN state for this user
          const hasPIN = await authService.hasPIN(session.user.id);
          const pinExpired = hasPIN ? await authService.isPINExpired(session.user.id) : true;
          setPinState({ isPinSet: hasPIN, isPinExpired: pinExpired });
          setLoginMode(hasPIN && !pinExpired ? 'pin' : 'password');
          setRememberedUser(session.user.id, session.user.name);
        }
        // If no remembered session, user will be redirected to /login by AuthGuard
      } catch (err) {
        console.error('[App] Bootstrap failed:', err);
      } finally {
        setInitialized(true);
        // Initialize sync counts and start auto-sync timer (best effort)
        syncService.initSyncCounts().catch(() => {});
        syncService.startAutoSync().catch(() => {});
      }
    }

    bootstrap();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (blockedDevices !== null) {
    return <DeviceLimitPage activeDevices={blockedDevices} />;
  }

  if (subscriptionBlock !== null) {
    return <SubscriptionBlockPage status={subscriptionBlock.status} expiredAt={subscriptionBlock.expiredAt} />;
  }

  const subContextValue = useMemo(() => ({ expiryWarningDays }), [expiryWarningDays]);

  return (
    <SubscriptionContext.Provider value={subContextValue}>
      <ErrorBoundary>
        <ToastProvider>
          <RouterProvider router={router} />
          {showPinSetup && <PinSetupModal />}
        </ToastProvider>
      </ErrorBoundary>
    </SubscriptionContext.Provider>
  );
}
