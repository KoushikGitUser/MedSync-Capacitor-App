import { reportStorageAdapter } from './report-storage-adapter';
import { nowISO } from '@/utils/date';

export const reportService = {
  /**
   * Generate a report for the given type and date range.
   * @param {string} reportType - One of the REPORT_TYPES keys.
   * @param {string} dateFrom - YYYY-MM-DD
   * @param {string} dateTo - YYYY-MM-DD
   * @returns {Promise<{ rows: object[], generatedAt: string }>}
   */
  async generateReport(reportType, dateFrom, dateTo, partyId = null) {
    let rows = [];

    switch (reportType) {
      case 'daily-sales':
        rows = await reportStorageAdapter.getDailySales(dateFrom, dateTo);
        break;
      case 'monthly-sales':
        rows = await reportStorageAdapter.getMonthlySales(dateFrom, dateTo);
        break;
      case 'profit':
        rows = await reportStorageAdapter.getProfitReport(dateFrom, dateTo);
        break;
      case 'purchase':
        rows = await reportStorageAdapter.getPurchaseReport(dateFrom, dateTo);
        break;
      case 'expiry':
        rows = await reportStorageAdapter.getExpiryReport();
        break;
      case 'gstr1':
        rows = await reportStorageAdapter.getGSTR1(dateFrom, dateTo);
        break;
      case 'gstr3b':
        rows = await reportStorageAdapter.getGSTR3B(dateFrom, dateTo);
        break;
      case 'schedule-h1':
        rows = await reportStorageAdapter.getScheduleH1(dateFrom, dateTo);
        break;
      case 'schedule-x':
        rows = await reportStorageAdapter.getScheduleX(dateFrom, dateTo);
        break;
      case 'supplier-outstanding':
        rows = await reportStorageAdapter.getSupplierOutstanding();
        break;
      case 'customer-outstanding':
        rows = await reportStorageAdapter.getCustomerOutstanding();
        break;
      case 'stock-valuation':
        rows = await reportStorageAdapter.getStockValuation();
        break;
      case 'sales-register':
        rows = await reportStorageAdapter.getSalesRegister(dateFrom, dateTo);
        break;
      case 'medicine-sales':
        rows = await reportStorageAdapter.getMedicineSalesReport(dateFrom, dateTo);
        break;
      case 'low-stock':
        rows = await reportStorageAdapter.getLowStockReport();
        break;
      case 'party-sales':
        rows = await reportStorageAdapter.getPartySales(dateFrom, dateTo);
        break;
      case 'party-outstanding-aging':
        rows = await reportStorageAdapter.getPartyOutstandingAging();
        break;
      case 'collection-report':
        rows = await reportStorageAdapter.getCollectionReport(dateFrom, dateTo);
        break;
      case 'wholesale-gstr1':
        rows = await reportStorageAdapter.getWholesaleGSTR1(dateFrom, dateTo);
        break;
      case 'wholesale-gstr-cdn':
        rows = await reportStorageAdapter.getWholesaleCDN(dateFrom, dateTo);
        break;
      case 'salesman-performance':
        rows = await reportStorageAdapter.getSalesmanPerformance(dateFrom, dateTo);
        break;
      case 'party-statement':
        rows = await reportStorageAdapter.getPartyStatement(partyId, dateFrom, dateTo);
        break;
      default:
        rows = [];
    }

    return { rows: rows || [], generatedAt: nowISO() };
  },
};
