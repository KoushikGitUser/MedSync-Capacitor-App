import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useMedicines from '@/hooks/useMedicines';
import usePermissions from '@/hooks/usePermissions';
import { useViewPreference } from '@/hooks/useViewPreference';
import { PERMISSIONS } from '@/constants/permissions';
import SearchBar from '@/components/common/SearchBar';
import EmptyState from '@/components/common/EmptyState';
import Pagination from '@/components/common/Pagination';
import FloatingActionButton from '@/components/common/FloatingActionButton';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import MedicineCard from '@/components/medicines/MedicineCard';
import MedicineFilterTabs from '@/components/medicines/MedicineFilterTabs';
import ViewToggle from '@/components/common/ViewToggle';
import { daysUntilExpiry, formatExpiry } from '@/utils/date';

function MedicineTableRow({ medicine, onClick }) {
  const stock = medicine.total_stock ?? 0;
  const stockColor =
    stock === 0 ? 'text-danger' : stock <= 10 ? 'text-warning' : 'text-success';

  let expiryLabel = '—';
  let expiryColor = 'text-neutral-muted';
  if (medicine.nearest_expiry) {
    const days = daysUntilExpiry(medicine.nearest_expiry);
    if (days < 0) { expiryLabel = 'Exp'; expiryColor = 'text-danger'; }
    else if (days <= 30) { expiryLabel = `${days}d`; expiryColor = 'text-danger'; }
    else if (days <= 90) { expiryLabel = `${days}d`; expiryColor = 'text-warning'; }
    else { expiryLabel = formatExpiry(medicine.nearest_expiry); }
  }

  return (
    <button
      onClick={onClick}
      className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
    >
      <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">
        {medicine.name}
      </span>
      <span className={`text-xs font-mono w-16 shrink-0 text-right ${stockColor}`}>
        {stock === 0 ? 'OOS' : `${stock}${medicine.unit ? ` ${medicine.unit}` : ''}`}
      </span>
      <span className={`text-xs w-16 shrink-0 text-right ${expiryColor}`}>
        {expiryLabel}
      </span>
    </button>
  );
}

export default function MedicineListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const [view, setView] = useViewPreference('medicines');

  const {
    medicines,
    totalCount,
    currentPage,
    totalPages,
    isLoading,
    searchQuery,
    activeFilter,
    setSearchQuery,
    setActiveFilter,
    setPage,
  } = useMedicines();

  return (
    <div className="p-4 pb-24 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-neutral-text">
          {t('medicines.title')}
          {totalCount > 0 && (
            <span className="text-xs font-normal text-neutral-muted ml-2">({totalCount})</span>
          )}
        </h1>
        <ViewToggle view={view} onToggle={setView} />
      </div>

      <SearchBar
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder={t('medicines.search')}
      />

      <MedicineFilterTabs
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
      />

      {isLoading ? (
        <LoadingSpinner />
      ) : medicines.length === 0 ? (
        <EmptyState
          icon={
            <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
            </svg>
          }
          title={searchQuery ? t('medicines.noResults') : t('medicines.noMedicines')}
          message={searchQuery ? null : t('medicines.addFirst')}
          action={
            !searchQuery && can(PERMISSIONS.ADD_MEDICINE)
              ? { label: t('medicines.addNew'), onClick: () => navigate('/medicines/new') }
              : null
          }
        />
      ) : view === 'table' ? (
        <div className="card overflow-hidden divide-y divide-neutral-border/30">
          <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
            <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Name</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-16 text-right">Stock</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-16 text-right">Expiry</span>
          </div>
          {medicines.map((med) => (
            <MedicineTableRow
              key={med.id}
              medicine={med}
              onClick={() => navigate(`/medicines/${med.id}`)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {medicines.map((med) => (
            <MedicineCard
              key={med.id}
              medicine={med}
              onClick={() => navigate(`/medicines/${med.id}`)}
            />
          ))}
        </div>
      )}

      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setPage}
        disabled={isLoading}
      />

      {can(PERMISSIONS.ADD_MEDICINE) && (
        <FloatingActionButton
          onClick={() => navigate('/medicines/new')}
          label={t('medicines.addNew')}
        />
      )}
    </div>
  );
}
