import { Navigate, Outlet } from 'react-router-dom';
import useAuthStore from '@/stores/authStore';

export default function PublicGuard() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isOnboarded = useAuthStore((s) => s.isOnboarded);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  if (!isInitialized) return null;

  // Authenticated users shouldn't see login/onboarding
  if (isAuthenticated && isOnboarded) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
