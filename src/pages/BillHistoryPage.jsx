import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useBillHistory from '@/hooks/useBillHistory';
import SearchBar from '@/components/common/SearchBar';
import EmptyState from '@/components/common/EmptyState';
import Pagination from '@/components/common/Pagination';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import BillCard from '@/components/pos/BillCard';
import BillFilterTabs from '@/components/pos/BillFilterTabs';

export default function BillHistoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const {
    bills,
    totalCount,
    currentPage,
    totalPages,
    isLoading,
    searchQuery,
    activeFilter,
    setSearchQuery,
    setActiveFilter,
    setPage,
  } = useBillHistory();

  return (
    <div className="p-4 pb-24 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-neutral-text">
          {t('bills.title')}
          {totalCount > 0 && (
            <span className="text-xs font-normal text-neutral-muted ml-2">({totalCount})</span>
          )}
        </h1>
      </div>

      <SearchBar
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder={t('common.search')}
      />

      <BillFilterTabs
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
      />

      {isLoading ? (
        <LoadingSpinner />
      ) : bills.length === 0 ? (
        <EmptyState
          icon={
            <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 14.25l6-6m4.5-3.493V21.75l-3.75-1.5-3.75 1.5-3.75-1.5-3.75 1.5V4.757c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0c1.1.128 1.907 1.077 1.907 2.185zM9.75 9h.008v.008H9.75V9zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm4.125 4.5h.008v.008h-.008V13.5zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
            </svg>
          }
          title={searchQuery ? t('pos.noBillsFound') : t('pos.noBills')}
          message={searchQuery ? null : t('pos.startBilling')}
          action={
            !searchQuery
              ? { label: t('dashboard.newBill'), onClick: () => navigate('/pos') }
              : null
          }
        />
      ) : (
        <div className="flex flex-col gap-2">
          {bills.map((bill) => (
            <BillCard
              key={bill.id}
              bill={bill}
              onClick={() => navigate(`/bills/${bill.id}`)}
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
    </div>
  );
}
