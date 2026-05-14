import { useState, useEffect, useCallback } from 'react';
import salesService from '@/services/sales.service';
import inventoryService from '@/services/inventory.service';
import { medicineStorageAdapter } from '@/services/medicine-storage-adapter';
import useSyncStore from '@/stores/syncStore';
import useDashboardPrefs from '@/hooks/useDashboardPrefs';

function deriveComparisonDate(period) {
  const d = new Date();
  if (period === 'last_week') d.setDate(d.getDate() - 7);
  else if (period === 'last_month') d.setMonth(d.getMonth() - 1);
  else d.setDate(d.getDate() - 1); // default: yesterday
  return d.toISOString().slice(0, 10);
}

const DEFAULT_SUMMARY = {
  bill_count: 0,
  return_count: 0,
  total_sales: 0,
  cash_total: 0,
  upi_total: 0,
  card_total: 0,
  credit_total: 0,
};

export default function useDashboard() {
  const [summary, setSummary] = useState(DEFAULT_SUMMARY);
  const [yesterdaySummary, setYesterdaySummary] = useState(DEFAULT_SUMMARY);
  const [weeklyData, setWeeklyData] = useState([0, 0, 0, 0, 0, 0, 0]);
  const [alertCounts, setAlertCounts] = useState({ lowStock: 0, expiring: 0 });
  const [top3LowStock, setTop3LowStock] = useState([]);
  const [top3Expiring, setTop3Expiring] = useState([]);
  const [monthlySales, setMonthlySales] = useState([]);
  const [topMedicines, setTopMedicines] = useState([]);
  const [profitMTD, setProfitMTD] = useState({ revenue: 0, cost: 0, profit: 0 });
  const [mtdSummary, setMtdSummary] = useState({ bills_mtd: 0, revenue_mtd: 0, avg_bill: 0, bills_lm_same: 0, revenue_lm_same: 0 });
  const [customerCredit, setCustomerCredit] = useState({ count: 0, total: 0 });
  const [recentBills, setRecentBills] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const pendingSync = useSyncStore((s) => s.pendingCount);
  const { chartPeriod, topItemsCount, comparisonPeriod } = useDashboardPrefs();

  const fetchAll = useCallback(async () => {
    setIsLoading(true);
    const compDate = deriveComparisonDate(comparisonPeriod);
    try {
      const [dailySummary, ydaySummary, weekly, monthly, topMeds, profit, mtd, credit, lowStockItems, expiringResult, billsResult] = await Promise.all([
        salesService.getDailySummary(),
        salesService.getDailySummary(compDate),
        salesService.getWeeklySales(),
        salesService.getMonthlySales(chartPeriod),
        salesService.getTopMedicines(topItemsCount),
        salesService.getProfitMTD(),
        salesService.getMonthlySummaryMTD(),
        salesService.getCustomerCreditSummary(),
        inventoryService.getLowStockMedicines(),
        medicineStorageAdapter.searchMedicines('', { filter: 'expiring', page: 1, limit: 4 }),
        salesService.searchSales('', { filter: 'all', page: 1 }),
      ]);

      setSummary(dailySummary || DEFAULT_SUMMARY);
      setYesterdaySummary(ydaySummary || DEFAULT_SUMMARY);
      setWeeklyData(Array.isArray(weekly) ? weekly : [0, 0, 0, 0, 0, 0, 0]);
      setMonthlySales(Array.isArray(monthly) ? monthly : []);
      setTopMedicines(Array.isArray(topMeds) ? topMeds : []);
      setProfitMTD(profit || { revenue: 0, cost: 0, profit: 0 });
      setMtdSummary(mtd || { bills_mtd: 0, revenue_mtd: 0, avg_bill: 0, bills_lm_same: 0, revenue_lm_same: 0 });
      setCustomerCredit(credit || { count: 0, total: 0 });

      const lowStock = Array.isArray(lowStockItems) ? lowStockItems : [];
      setAlertCounts({
        lowStock: lowStock.length,
        expiring: expiringResult?.totalCount || 0,
      });
      setTop3LowStock(lowStock.slice(0, 3));
      setTop3Expiring((expiringResult?.medicines || []).slice(0, 3));
      setRecentBills((billsResult?.sales || []).slice(0, 5));
    } catch (err) {
      console.error('[useDashboard] Fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [chartPeriod, topItemsCount, comparisonPeriod]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return {
    summary,
    yesterdaySummary,
    weeklyData,
    monthlySales,
    topMedicines,
    profitMTD,
    mtdSummary,
    customerCredit,
    alertCounts: { ...alertCounts, pendingSync },
    top3LowStock,
    top3Expiring,
    recentBills,
    isLoading,
    refresh: fetchAll,
  };
}
