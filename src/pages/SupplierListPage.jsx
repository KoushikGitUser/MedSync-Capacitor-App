import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useSuppliers from '@/hooks/useSuppliers';
import usePermissions from '@/hooks/usePermissions';
import { useViewPreference } from '@/hooks/useViewPreference';
import { PERMISSIONS } from '@/constants/permissions';
import SearchBar from '@/components/common/SearchBar';
import EmptyState from '@/components/common/EmptyState';
import Pagination from '@/components/common/Pagination';
import FloatingActionButton from '@/components/common/FloatingActionButton';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import SupplierCard from '@/components/purchase/SupplierCard';
import ViewToggle from '@/components/common/ViewToggle';
import { formatCurrency } from '@/utils/money';

function SupplierTableRow({ supplier, onClick }) {
  const outstanding = supplier.outstanding_amount || 0;
  return (
    <button
      onClick={onClick}
      className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
    >
      <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">
        {supplier.name}
      </span>
      <span className="text-xs text-neutral-muted w-28 shrink-0 truncate">
        {supplier.phone || '—'}
      </span>
      <span className={`text-xs font-mono w-20 shrink-0 text-right ${outstanding > 0 ? 'text-danger' : 'text-neutral-muted'}`}>
        {outstanding > 0 ? formatCurrency(outstanding) : '—'}
      </span>
    </button>
  );
}

export default function SupplierListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const [view, setView] = useViewPreference('suppliers');

  const {
    suppliers,
    totalCount,
    currentPage,
    totalPages,
    isLoading,
    searchQuery,
    setSearchQuery,
    setPage,
  } = useSuppliers();

  return (
    <div className="p-4 pb-24 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-neutral-text">
          {t('suppliers.title')}
          {totalCount > 0 && (
            <span className="text-xs font-normal text-neutral-muted ml-2">({totalCount})</span>
          )}
        </h1>
        <ViewToggle view={view} onToggle={setView} />
      </div>

      <SearchBar
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder={t('common.search')}
      />

      {isLoading ? (
        <LoadingSpinner />
      ) : suppliers.length === 0 ? (
        <EmptyState
          icon={
            <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 003.741-.479 3 3 0 00-4.682-2.72m.94 3.198l.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0112 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 016 18.719m12 0a5.971 5.971 0 00-.941-3.197m0 0A5.995 5.995 0 0012 12.75a5.995 5.995 0 00-5.058 2.772m0 0a3 3 0 00-4.681 2.72 8.986 8.986 0 003.74.477m.94-3.197a5.971 5.971 0 00-.94 3.197M15 6.75a3 3 0 11-6 0 3 3 0 016 0zm6 3a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0zm-13.5 0a2.25 2.25 0 11-4.5 0 2.25 2.25 0 014.5 0z" />
            </svg>
          }
          title={searchQuery ? t('suppliers.noResults') : t('suppliers.noSuppliers')}
          message={searchQuery ? null : t('suppliers.addFirst')}
          action={
            !searchQuery && can(PERMISSIONS.CREATE_PURCHASE)
              ? { label: t('suppliers.addNew'), onClick: () => navigate('/suppliers/new') }
              : null
          }
        />
      ) : view === 'table' ? (
        <div className="card overflow-hidden divide-y divide-neutral-border/30">
          <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
            <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Name</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-28">Phone</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20 text-right">Outstanding</span>
          </div>
          {suppliers.map((supplier) => (
            <SupplierTableRow
              key={supplier.id}
              supplier={supplier}
              onClick={() => navigate(`/suppliers/${supplier.id}/edit`)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {suppliers.map((supplier) => (
            <SupplierCard
              key={supplier.id}
              supplier={supplier}
              onClick={() => navigate(`/suppliers/${supplier.id}/edit`)}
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

      {can(PERMISSIONS.CREATE_PURCHASE) && (
        <FloatingActionButton
          onClick={() => navigate('/suppliers/new')}
          label={t('suppliers.addNew')}
        />
      )}
    </div>
  );
}
