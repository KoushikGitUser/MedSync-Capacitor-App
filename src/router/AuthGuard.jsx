import { Navigate, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuthStore from '@/stores/authStore';

export default function AuthGuard() {
  const { t } = useTranslation();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const isOnboarded = useAuthStore((s) => s.isOnboarded);

  // Show splash screen while loading
  if (!isInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-surface">
        <div className="text-center">
          <h1 className="text-xl font-semibold text-primary mb-2">MedSync Pro</h1>
          <p className="text-neutral-muted text-sm">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  // Redirect to onboarding if no pharmacy is set up
  if (!isOnboarded) {
    return <Navigate to="/onboarding" replace />;
  }

  // Redirect to login if not authenticated
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
