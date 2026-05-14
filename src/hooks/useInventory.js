import { useEffect, useCallback } from 'react';
import useInventoryStore from '@/stores/inventoryStore';
import inventoryService from '@/services/inventory.service';
import { INVENTORY_PAGE_SIZE } from '@/constants/inventory-options';

export default function useInventory() {
  const medicines = useInventoryStore((s) => s.medicines);
  const totalCount = useInventoryStore((s) => s.totalCount);
  const currentPage = useInventoryStore((s) => s.currentPage);
  const totalPages = useInventoryStore((s) => s.totalPages);
  const isLoading = useInventoryStore((s) => s.isLoading);
  const searchQuery = useInventoryStore((s) => s.searchQuery);
  const activeFilter = useInventoryStore((s) => s.activeFilter);
  const summary = useInventoryStore((s) => s.summary);
  const isSummaryLoading = useInventoryStore((s) => s.isSummaryLoading);

  const setMedicines = useInventoryStore((s) => s.setMedicines);
  const setLoading = useInventoryStore((s) => s.setLoading);
  const setSearchQuery = useInventoryStore((s) => s.setSearchQuery);
  const setActiveFilter = useInventoryStore((s) => s.setActiveFilter);
  const setPage = useInventoryStore((s) => s.setPage);
  const setSummary = useInventoryStore((s) => s.setSummary);
  const setSummaryLoading = useInventoryStore((s) => s.setSummaryLoading);

  const fetchMedicines = useCallback(async () => {
    setLoading(true);
    try {
      const result = await inventoryService.searchInventory(searchQuery, {
        filter: activeFilter,
        page: currentPage,
      });
      const pages = Math.ceil((result.totalCount || 0) / INVENTORY_PAGE_SIZE) || 1;
      setMedicines(result.medicines, result.totalCount, pages);
    } catch (err) {
      console.error('[useInventory] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, activeFilter, currentPage, setMedicines, setLoading]);

  const fetchSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const data = await inventoryService.getStockSummary();
      setSummary(data);
    } catch (err) {
      console.error('[useInventory] Summary error:', err);
    } finally {
      setSummaryLoading(false);
    }
  }, [setSummary, setSummaryLoading]);

  useEffect(() => {
    fetchMedicines();
  }, [fetchMedicines]);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  return {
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
    refresh: fetchMedicines,
    refreshSummary: fetchSummary,
  };
}
