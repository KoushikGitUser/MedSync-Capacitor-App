import { useEffect, useCallback } from 'react';
import useSupplierStore from '@/stores/supplierStore';
import supplierService from '@/services/supplier.service';

export default function useSuppliers() {
  const suppliers = useSupplierStore((s) => s.suppliers);
  const totalCount = useSupplierStore((s) => s.totalCount);
  const currentPage = useSupplierStore((s) => s.currentPage);
  const totalPages = useSupplierStore((s) => s.totalPages);
  const isLoading = useSupplierStore((s) => s.isLoading);
  const searchQuery = useSupplierStore((s) => s.searchQuery);
  const setSuppliers = useSupplierStore((s) => s.setSuppliers);
  const setLoading = useSupplierStore((s) => s.setLoading);
  const setSearchQuery = useSupplierStore((s) => s.setSearchQuery);
  const setPage = useSupplierStore((s) => s.setPage);

  const fetchSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const result = await supplierService.searchSuppliers(searchQuery, {
        page: currentPage,
      });
      setSuppliers(result.suppliers, result.totalCount, result.totalPages);
    } catch (err) {
      console.error('[useSuppliers] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, currentPage, setSuppliers, setLoading]);

  useEffect(() => {
    fetchSuppliers();
  }, [fetchSuppliers]);

  return {
    suppliers,
    totalCount,
    currentPage,
    totalPages,
    isLoading,
    searchQuery,
    setSearchQuery,
    setPage,
    refresh: fetchSuppliers,
  };
}
