import { useEffect, useCallback } from 'react';
import useMedicineStore from '@/stores/medicineStore';
import medicineService from '@/services/medicine.service';

export default function useMedicines() {
  const medicines = useMedicineStore((s) => s.medicines);
  const totalCount = useMedicineStore((s) => s.totalCount);
  const currentPage = useMedicineStore((s) => s.currentPage);
  const totalPages = useMedicineStore((s) => s.totalPages);
  const isLoading = useMedicineStore((s) => s.isLoading);
  const searchQuery = useMedicineStore((s) => s.searchQuery);
  const activeFilter = useMedicineStore((s) => s.activeFilter);
  const setMedicines = useMedicineStore((s) => s.setMedicines);
  const setLoading = useMedicineStore((s) => s.setLoading);
  const setSearchQuery = useMedicineStore((s) => s.setSearchQuery);
  const setActiveFilter = useMedicineStore((s) => s.setActiveFilter);
  const setPage = useMedicineStore((s) => s.setPage);

  const fetchMedicines = useCallback(async () => {
    setLoading(true);
    try {
      const result = await medicineService.searchMedicines(searchQuery, {
        filter: activeFilter,
        page: currentPage,
      });
      setMedicines(result.medicines, result.totalCount, result.totalPages);
    } catch (err) {
      console.error('[useMedicines] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, activeFilter, currentPage, setMedicines, setLoading]);

  useEffect(() => {
    fetchMedicines();
  }, [fetchMedicines]);

  return {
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
    refresh: fetchMedicines,
  };
}
