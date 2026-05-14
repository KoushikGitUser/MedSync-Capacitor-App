import { useEffect, useCallback } from 'react';
import usePosStore from '@/stores/posStore';
import salesService from '@/services/sales.service';
import useToast from '@/hooks/useToast';
import { useTranslation } from 'react-i18next';

export default function useBillHistory() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const bills = usePosStore((s) => s.bills);
  const totalCount = usePosStore((s) => s.totalBillCount);
  const currentPage = usePosStore((s) => s.billCurrentPage);
  const totalPages = usePosStore((s) => s.billTotalPages);
  const isLoading = usePosStore((s) => s.isBillsLoading);
  const searchQuery = usePosStore((s) => s.billSearchQuery);
  const activeFilter = usePosStore((s) => s.billActiveFilter);
  const setBills = usePosStore((s) => s.setBills);
  const setLoading = usePosStore((s) => s.setBillsLoading);
  const setSearchQuery = usePosStore((s) => s.setBillSearchQuery);
  const setActiveFilter = usePosStore((s) => s.setBillActiveFilter);
  const setPage = usePosStore((s) => s.setBillPage);

  const fetchBills = useCallback(async () => {
    setLoading(true);
    try {
      const result = await salesService.searchSales(searchQuery, {
        filter: activeFilter,
        page: currentPage,
      });
      setBills(result.sales, result.totalCount, result.totalPages);
    } catch (err) {
      console.error('[useBillHistory] Fetch error:', err);
      showToast({ message: t('toast.loadFailed'), type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [searchQuery, activeFilter, currentPage, setBills, setLoading, showToast, t]);

  useEffect(() => {
    fetchBills();
  }, [fetchBills]);

  return {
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
    refresh: fetchBills,
  };
}
