import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useInventory from '@/hooks/useInventory';
import usePermissions from '@/hooks/usePermissions';
import { PERMISSIONS } from '@/constants/permissions';
import InventorySummaryCards from '@/components/inventory/InventorySummaryCards';
import InventoryFilterTabs from '@/components/inventory/InventoryFilterTabs';
import SearchBar from '@/components/common/SearchBar';
import MedicineCard from '@/components/medicines/MedicineCard';
import Pagination from '@/components/common/Pagination';
import EmptyState from '@/components/common/EmptyState';
import LoadingSpinner from '@/components/common/LoadingSpinner';

export default function InventoryOverviewPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();

  const {
    medicines,
    totalCount,
    currentPage,
    totalPages,
    isLoading,
    searchQuery,
    activeFilter,
    summary,
    isSummaryLoading,
    setSearchQuery,
    setActiveFilter,
    setPage,
  } = useInventory();

  return (
    <div className="p-4 pb-24">
      <h1 className="text-xl font-semibold text-neutral-text mb-3">
        {t('inventory.title')}
      </h1>

      {/* Summary Cards */}
      <InventorySummaryCards summary={summary} isLoading={isSummaryLoading} />

      {/* Action Buttons */}
      {can(PERMISSIONS.ADJUST_STOCK) && (
        <div className="flex gap-2 mt-3">
          <button
            onClick={() => navigate('/inventory/adjust')}
            className="flex-1 text-xs font-medium py-2 rounded-lg border border-primary text-primary text-center"
          >
            {t('inventory.adjust')}
          </button>
          <button
            onClick={() => navigate('/purchases/orders/new')}
            className="flex-1 text-xs font-medium py-2 rounded-lg border border-primary text-primary text-center"
          >
            {t('inventory.generatePO')}
          </button>
        </div>
      )}

      {/* Search */}
      <div className="mt-3">
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder={t('inventory.search')}
        />
      </div>

      {/* Filter Tabs */}
      <div className="mt-2">
        <InventoryFilterTabs
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
        />
      </div>

      {/* Results Count */}
      {!isLoading && totalCount > 0 && (
        <p className="text-xs text-neutral-muted mt-2">
          {totalCount} {t('inventory.totalMedicines').toLowerCase()}
        </p>
      )}

      {/* Medicine List */}
      <div className="mt-2 flex flex-col gap-2">
        {isLoading ? (
          <LoadingSpinner />
        ) : medicines.length > 0 ? (
          medicines.map((medicine) => (
            <MedicineCard
              key={medicine.id}
              medicine={medicine}
              onClick={() => navigate(`/medicines/${medicine.id}`)}
            />
          ))
        ) : (
          <EmptyState
            icon={
              <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
              </svg>
            }
            title={t('inventory.noResults')}
          />
        )}
      </div>

      {/* Pagination */}
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setPage}
        disabled={isLoading}
      />
    </div>
  );
}
