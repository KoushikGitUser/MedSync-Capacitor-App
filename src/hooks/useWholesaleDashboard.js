import { useState, useEffect, useCallback } from 'react';
import partyService from '@/services/party.service';
import inventoryService from '@/services/inventory.service';
import { medicineStorageAdapter } from '@/services/medicine-storage-adapter';
import useSyncStore from '@/stores/syncStore';

export default function useWholesaleDashboard() {
  const [stats, setStats] = useState({
    totalOutstanding: 0,
    todayInvoiceCount: 0,
    todayInvoiceTotal: 0,
    yesterdayInvoiceTotal: 0,
    pendingOrderCount: 0,
    pendingOrderTotal: 0,
    topDebtors: [],
  });
  const [agingBuckets, setAgingBuckets] = useState({ d0_30: 0, d31_60: 0, d61_90: 0, d90plus: 0 });
  const [collectionsData, setCollectionsData] = useState([]);
  const [salesmanData, setSalesmanData] = useState([]);
  const [partyTrend, setPartyTrend] = useState({ parties: [], weeks: [] });
  const [alertCounts, setAlertCounts] = useState({ lowStock: 0, expiring: 0 });
  const [isLoading, setIsLoading] = useState(true);

  const pendingSync = useSyncStore((s) => s.pendingCount);

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [dashStats, aging, collections, salesman, trend, lowStockItems, expiringResult] = await Promise.all([
        partyService.getWholesaleDashboardStats(),
        partyService.getOutstandingAging(),
        partyService.getCollectionsVsInvoicing(),
        partyService.getSalesmanPerformanceMTD(),
        partyService.getPartyWeeklyTrend(),
        inventoryService.getLowStockMedicines(),
        medicineStorageAdapter.searchMedicines('', { filter: 'expiring', page: 1, limit: 1 }),
      ]);

      setAgingBuckets(aging || { d0_30: 0, d31_60: 0, d61_90: 0, d90plus: 0 });
      setCollectionsData(Array.isArray(collections) ? collections : []);
      setSalesmanData(Array.isArray(salesman) ? salesman : []);
      setPartyTrend(trend && trend.parties ? trend : { parties: [], weeks: [] });
      setStats(dashStats || {
        totalOutstanding: 0,
        todayInvoiceCount: 0,
        todayInvoiceTotal: 0,
        yesterdayInvoiceTotal: 0,
        pendingOrderCount: 0,
        pendingOrderTotal: 0,
        topDebtors: [],
      });
      setAlertCounts({
        lowStock: Array.isArray(lowStockItems) ? lowStockItems.length : 0,
        expiring: expiringResult?.totalCount || 0,
      });
    } catch (err) {
      console.error('[useWholesaleDashboard] Fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return {
    stats,
    agingBuckets,
    collectionsData,
    salesmanData,
    partyTrend,
    alertCounts: { ...alertCounts, pendingSync },
    isLoading,
    refresh: fetchAll,
  };
}
