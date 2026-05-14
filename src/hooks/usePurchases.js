import { useEffect, useCallback } from 'react';
import usePurchaseStore from '@/stores/purchaseStore';
import purchaseService from '@/services/purchase.service';

export default function usePurchases() {
  const purchases = usePurchaseStore((s) => s.purchases);
  const totalCount = usePurchaseStore((s) => s.totalCount);
  const currentPage = usePurchaseStore((s) => s.currentPage);
  const totalPages = usePurchaseStore((s) => s.totalPages);
  const isLoading = usePurchaseStore((s) => s.isLoading);
  const searchQuery = usePurchaseStore((s) => s.searchQuery);
  const activeFilter = usePurchaseStore((s) => s.activeFilter);
  const setPurchases = usePurchaseStore((s) => s.setPurchases);
  const setLoading = usePurchaseStore((s) => s.setLoading);
  const setSearchQuery = usePurchaseStore((s) => s.setSearchQuery);
  const setActiveFilter = usePurchaseStore((s) => s.setActiveFilter);
  const setPage = usePurchaseStore((s) => s.setPage);

  const fetchPurchases = useCallback(async () => {
    setLoading(true);
    try {
      const result = await purchaseService.searchPurchases(searchQuery, {
        filter: activeFilter,
        page: currentPage,
      });
      setPurchases(result.purchases, result.totalCount, result.totalPages);
    } catch (err) {
      console.error('[usePurchases] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, activeFilter, currentPage, setPurchases, setLoading]);

  useEffect(() => {
    fetchPurchases();
  }, [fetchPurchases]);

  return {
    purchases,
    totalCount,
    currentPage,
    totalPages,
    isLoading,
    searchQuery,
    activeFilter,
    setSearchQuery,
    setActiveFilter,
    setPage,
    refresh: fetchPurchases,
  };
}
