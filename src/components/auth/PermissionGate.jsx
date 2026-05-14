import usePermissions from '@/hooks/usePermissions';

export default function PermissionGate({
  permission,
  permissions,
  requireAll = false,
  fallback = null,
  children,
}) {
  const { can, canAny, canAll } = usePermissions();

  let hasAccess = false;

  if (permission) {
    hasAccess = can(permission);
  } else if (permissions) {
    hasAccess = requireAll ? canAll(...permissions) : canAny(...permissions);
  }

  if (!hasAccess) return fallback;

  return children;
}
