import { useState, useEffect, useCallback } from 'react';
import usePharmacyStore from '@/stores/pharmacyStore';
import { settingsService } from '@/services/settings.service';

/**
 * Hook for managing staff user list in UserManagementPage.
 */
export default function useUserManagement() {
  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchUsers = useCallback(async () => {
    if (!pharmacy?.id) return;
    setIsLoading(true);
    try {
      const all = await settingsService.getStaffUsers(pharmacy.id);
      setUsers(all);
    } catch (err) {
      console.error('[useUserManagement]', err);
    } finally {
      setIsLoading(false);
    }
  }, [pharmacy?.id]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  return { users, isLoading, refresh: fetchUsers };
}
