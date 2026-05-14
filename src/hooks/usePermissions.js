import useAuthStore from '@/stores/authStore';
import { ROLE_PERMISSIONS, isRoleAtLeast } from '@/constants/permissions';

export default function usePermissions() {
  const user = useAuthStore((s) => s.user);

  const role = user?.role || 'cashier';
  const effectiveRole = role === 'staff' ? 'pharmacist' : role;
  const permissions = ROLE_PERMISSIONS[effectiveRole] || [];

  return {
    role: effectiveRole,
    permissions,

    can: (permission) => permissions.includes(permission),

    canAny: (...perms) => perms.some((p) => permissions.includes(p)),

    canAll: (...perms) => perms.every((p) => permissions.includes(p)),

    isAtLeast: (requiredRole) => isRoleAtLeast(effectiveRole, requiredRole),

    isOwner: effectiveRole === 'owner',
    isManager: effectiveRole === 'manager' || effectiveRole === 'owner',
  };
}
