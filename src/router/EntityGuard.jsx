import { Navigate, Outlet } from 'react-router-dom';
import usePharmacyStore from '@/stores/pharmacyStore';

/**
 * Restricts a route group to a specific entity type.
 * 'both' entity type passes all guards.
 * @param {'retailer'|'wholesaler'} type - Required entity type to access children.
 * @param {string} redirectTo - Where to send the wrong entity type.
 */
export default function EntityGuard({ type, redirectTo = '/dashboard' }) {
  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const entityType = pharmacy?.entity_type || 'retailer';

  if (entityType !== type && entityType !== 'both') return <Navigate to={redirectTo} replace />;

  return <Outlet />;
}
