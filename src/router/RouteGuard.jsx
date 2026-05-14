import { Navigate, Outlet } from 'react-router-dom';
import usePermissions from '@/hooks/usePermissions';

export default function RouteGuard({
  permission,
  permissions,
  requireAll = false,
  redirectTo = '/dashboard',
}) {
  const { can, canAny, canAll } = usePermissions();

  let hasAccess = false;

  if (permission) {
    hasAccess = can(permission);
  } else if (permissions) {
    hasAccess = requireAll ? canAll(...permissions) : canAny(...permissions);
  }

  if (!hasAccess) return <Navigate to={redirectTo} replace />;

  return <Outlet />;
}
