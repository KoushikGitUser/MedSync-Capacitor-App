/**
 * Report type configurations for all 12 report types.
 * Each entry defines: key, label key, columns, whether it needs a date range,
 * a short description key, and its category.
 */

export const REPORT_CATEGORIES = {
  SALES: 'sales',
  PURCHASE: 'purchase',
  INVENTORY: 'inventory',
  GST: 'gst',
  OUTSTANDING: 'outstanding',
  WHOLESALE: 'wholesale',
};

export const REPORT_TYPES = [
  // ── Sales ──────────────────────────────────────────────────────────────
  {
    key: 'daily-sales',
    labelKey: 'reports.dailySales',
    descKey: 'reports.desc.dailySales',
    category: REPORT_CATEGORIES.SALES,
    needsDateRange: true,
    icon: '📊',
    columns: [
      { key: 'sale_date', labelKey: 'reports.columns.date', type: 'date' },
      { key: 'total_bills', labelKey: 'reports.columns.totalBills', type: 'number' },
      { key: 'total_sales', labelKey: 'reports.columns.totalSales', type: 'currency' },
      { key: 'total_returns', labelKey: 'reports.columns.totalReturns', type: 'currency' },
      { key: 'net_sales', labelKey: 'reports.columns.netSales', type: 'currency' },
      { key: 'total_gst', labelKey: 'reports.columns.totalGST', type: 'currency' },
    ],
  },
  {
    key: 'monthly-sales',
    labelKey: 'reports.monthlySales',
    descKey: 'reports.desc.monthlySales',
    category: REPORT_CATEGORIES.SALES,
    needsDateRange: true,
    icon: '📅',
    columns: [
      { key: 'month', labelKey: 'reports.columns.month', type: 'text' },
      { key: 'total_bills', labelKey: 'reports.columns.totalBills', type: 'number' },
      { key: 'total_sales', labelKey: 'reports.columns.totalSales', type: 'currency' },
      { key: 'total_returns', labelKey: 'reports.columns.totalReturns', type: 'currency' },
      { key: 'total_gst', labelKey: 'reports.columns.totalGST', type: 'currency' },
    ],
  },
  {
    key: 'profit',
    labelKey: 'reports.profit',
    descKey: 'reports.desc.profit',
    category: REPORT_CATEGORIES.SALES,
    needsDateRange: true,
    icon: '💹',
    columns: [
      { key: 'sale_date', labelKey: 'reports.columns.date', type: 'date' },
      { key: 'revenue', labelKey: 'reports.columns.revenue', type: 'currency' },
      { key: 'cost', labelKey: 'reports.columns.cost', type: 'currency' },
      { key: 'profit', labelKey: 'reports.columns.profit', type: 'currency' },
    ],
  },
  // ── Purchase ───────────────────────────────────────────────────────────
  {
    key: 'purchase',
    labelKey: 'reports.purchase',
    descKey: 'reports.desc.purchase',
    category: REPORT_CATEGORIES.PURCHASE,
    needsDateRange: true,
    icon: '🛒',
    columns: [
      { key: 'invoice_date', labelKey: 'reports.columns.date', type: 'date' },
      { key: 'invoice_no', labelKey: 'reports.columns.invoiceNo', type: 'text' },
      { key: 'supplier_name', labelKey: 'reports.columns.supplierName', type: 'text' },
      { key: 'total_amount', labelKey: 'reports.columns.amount', type: 'currency' },
      { key: 'payment_status', labelKey: 'reports.columns.paymentStatus', type: 'text' },
    ],
  },
  // ── Inventory ──────────────────────────────────────────────────────────
  {
    key: 'expiry',
    labelKey: 'reports.expiry',
    descKey: 'reports.desc.expiry',
    category: REPORT_CATEGORIES.INVENTORY,
    needsDateRange: false,
    icon: '⏰',
    columns: [
      { key: 'name', labelKey: 'reports.columns.medicineName', type: 'text' },
      { key: 'batch_no', labelKey: 'reports.columns.batchNo', type: 'text' },
      { key: 'expiry_date', labelKey: 'reports.columns.expiryDate', type: 'date' },
      { key: 'stock_qty', labelKey: 'reports.columns.qty', type: 'number' },
      { key: 'mrp', labelKey: 'reports.columns.mrp', type: 'currency' },
    ],
  },
  {
    key: 'stock-valuation',
    labelKey: 'reports.stockValuation',
    descKey: 'reports.desc.stockValuation',
    category: REPORT_CATEGORIES.INVENTORY,
    needsDateRange: false,
    icon: '🏪',
    columns: [
      { key: 'name', labelKey: 'reports.columns.medicineName', type: 'text' },
      { key: 'manufacturer', labelKey: 'reports.columns.manufacturer', type: 'text' },
      { key: 'total_stock', labelKey: 'reports.columns.totalStock', type: 'number' },
      { key: 'cost_value', labelKey: 'reports.columns.costValue', type: 'currency' },
      { key: 'mrp_value', labelKey: 'reports.columns.mrpValue', type: 'currency' },
    ],
  },
  // ── GST & Compliance ──────────────────────────────────────────────────
  {
    key: 'gstr1',
    labelKey: 'reports.gstSummaryGSTR1',
    descKey: 'reports.desc.gstr1',
    category: REPORT_CATEGORIES.GST,
    needsDateRange: true,
    icon: '🧾',
    columns: [
      { key: 'hsn_code', labelKey: 'reports.columns.hsn', type: 'text' },
      { key: 'gst_percent', labelKey: 'reports.columns.gstPercent', type: 'number' },
      { key: 'total_qty', labelKey: 'reports.columns.qty', type: 'number' },
      { key: 'taxable_value', labelKey: 'reports.columns.taxableValue', type: 'currency' },
      { key: 'cgst', labelKey: 'reports.columns.cgst', type: 'currency' },
      { key: 'sgst', labelKey: 'reports.columns.sgst', type: 'currency' },
      { key: 'igst', labelKey: 'reports.columns.igst', type: 'currency' },
      { key: 'total', labelKey: 'reports.columns.amount', type: 'currency' },
    ],
  },
  {
    key: 'gstr3b',
    labelKey: 'reports.gstSummaryGSTR3B',
    descKey: 'reports.desc.gstr3b',
    category: REPORT_CATEGORIES.GST,
    needsDateRange: true,
    icon: '📋',
    columns: [
      { key: 'type', labelKey: 'reports.columns.type', type: 'text' },
      { key: 'taxable_value', labelKey: 'reports.columns.taxableValue', type: 'currency' },
      { key: 'cgst', labelKey: 'reports.columns.cgst', type: 'currency' },
      { key: 'sgst', labelKey: 'reports.columns.sgst', type: 'currency' },
      { key: 'igst', labelKey: 'reports.columns.igst', type: 'currency' },
      { key: 'total_gst', labelKey: 'reports.columns.totalGST', type: 'currency' },
    ],
  },
  {
    key: 'schedule-h1',
    labelKey: 'reports.scheduleH1',
    descKey: 'reports.desc.scheduleH1',
    category: REPORT_CATEGORIES.GST,
    needsDateRange: true,
    icon: '💊',
    columns: [
      { key: 'sale_date', labelKey: 'reports.columns.date', type: 'date' },
      { key: 'invoice_no', labelKey: 'reports.columns.invoiceNo', type: 'text' },
      { key: 'medicine_name', labelKey: 'reports.columns.medicineName', type: 'text' },
      { key: 'batch_no', labelKey: 'reports.columns.batchNo', type: 'text' },
      { key: 'qty', labelKey: 'reports.columns.qty', type: 'number' },
      { key: 'patient_name', labelKey: 'reports.columns.patientName', type: 'text' },
      { key: 'prescriber_name', labelKey: 'reports.columns.prescriberName', type: 'text' },
    ],
  },
  {
    key: 'schedule-x',
    labelKey: 'reports.scheduleX',
    descKey: 'reports.desc.scheduleX',
    category: REPORT_CATEGORIES.GST,
    needsDateRange: true,
    icon: '⚠️',
    columns: [
      { key: 'sale_date', labelKey: 'reports.columns.date', type: 'date' },
      { key: 'invoice_no', labelKey: 'reports.columns.invoiceNo', type: 'text' },
      { key: 'medicine_name', labelKey: 'reports.columns.medicineName', type: 'text' },
      { key: 'batch_no', labelKey: 'reports.columns.batchNo', type: 'text' },
      { key: 'qty', labelKey: 'reports.columns.qty', type: 'number' },
      { key: 'patient_name', labelKey: 'reports.columns.patientName', type: 'text' },
      { key: 'prescriber_name', labelKey: 'reports.columns.prescriberName', type: 'text' },
    ],
  },
  // ── Sales Register ─────────────────────────────────────────────────────
  {
    key: 'sales-register',
    labelKey: 'reports.salesRegister',
    descKey: 'reports.desc.salesRegister',
    category: REPORT_CATEGORIES.SALES,
    needsDateRange: true,
    icon: '🧾',
    columns: [
      { key: 'sale_date', labelKey: 'reports.columns.date', type: 'date' },
      { key: 'invoice_no', labelKey: 'reports.columns.invoiceNo', type: 'text' },
      { key: 'customer_name', labelKey: 'reports.columns.customerName', type: 'text' },
      { key: 'payment_mode', labelKey: 'reports.columns.paymentMode', type: 'text' },
      { key: 'items_count', labelKey: 'reports.columns.items', type: 'number' },
      { key: 'gross_amount', labelKey: 'reports.columns.grossAmount', type: 'currency' },
      { key: 'discount_amount', labelKey: 'reports.columns.discount', type: 'currency' },
      { key: 'net_amount', labelKey: 'reports.columns.netSales', type: 'currency' },
    ],
  },
  // ── Medicine Sales ─────────────────────────────────────────────────────
  {
    key: 'medicine-sales',
    labelKey: 'reports.medicineSales',
    descKey: 'reports.desc.medicineSales',
    category: REPORT_CATEGORIES.SALES,
    needsDateRange: true,
    icon: '💊',
    columns: [
      { key: 'medicine_name', labelKey: 'reports.columns.medicineName', type: 'text' },
      { key: 'category', labelKey: 'reports.columns.category', type: 'text' },
      { key: 'qty_sold', labelKey: 'reports.columns.qtySold', type: 'number' },
      { key: 'revenue', labelKey: 'reports.columns.revenue', type: 'currency' },
      { key: 'profit', labelKey: 'reports.columns.profit', type: 'currency' },
    ],
  },
  // ── Low Stock ──────────────────────────────────────────────────────────
  {
    key: 'low-stock',
    labelKey: 'reports.lowStock',
    descKey: 'reports.desc.lowStock',
    category: REPORT_CATEGORIES.INVENTORY,
    needsDateRange: false,
    icon: '⚠️',
    columns: [
      { key: 'name', labelKey: 'reports.columns.medicineName', type: 'text' },
      { key: 'category', labelKey: 'reports.columns.category', type: 'text' },
      { key: 'manufacturer', labelKey: 'reports.columns.manufacturer', type: 'text' },
      { key: 'current_stock', labelKey: 'reports.columns.currentStock', type: 'number' },
      { key: 'min_stock', labelKey: 'reports.columns.minStock', type: 'number' },
    ],
  },
  // ── Outstanding ────────────────────────────────────────────────────────
  {
    key: 'supplier-outstanding',
    labelKey: 'reports.supplierOutstanding',
    descKey: 'reports.desc.supplierOutstanding',
    category: REPORT_CATEGORIES.OUTSTANDING,
    needsDateRange: false,
    icon: '🏭',
    columns: [
      { key: 'name', labelKey: 'reports.columns.supplierName', type: 'text' },
      { key: 'phone', labelKey: 'reports.columns.phone', type: 'text' },
      { key: 'outstanding_amount', labelKey: 'reports.columns.outstandingAmount', type: 'currency' },
    ],
  },
  {
    key: 'customer-outstanding',
    labelKey: 'reports.customerOutstanding',
    descKey: 'reports.desc.customerOutstanding',
    category: REPORT_CATEGORIES.OUTSTANDING,
    needsDateRange: false,
    icon: '👤',
    columns: [
      { key: 'name', labelKey: 'reports.columns.customerName', type: 'text' },
      { key: 'phone', labelKey: 'reports.columns.phone', type: 'text' },
      { key: 'outstanding_amount', labelKey: 'reports.columns.outstandingAmount', type: 'currency' },
    ],
  },
  // ── Wholesale ──────────────────────────────────────────────────────────
  {
    key: 'party-sales',
    labelKey: 'reports.partySales',
    descKey: 'reports.desc.partySales',
    category: REPORT_CATEGORIES.WHOLESALE,
    needsDateRange: true,
    icon: '🏪',
    columns: [
      { key: 'party_name', labelKey: 'reports.columns.partyName', type: 'text' },
      { key: 'invoice_count', labelKey: 'reports.columns.totalBills', type: 'number' },
      { key: 'total_sales', labelKey: 'reports.columns.totalSales', type: 'currency' },
      { key: 'total_gst', labelKey: 'reports.columns.totalGST', type: 'currency' },
      { key: 'outstanding', labelKey: 'reports.columns.outstandingAmount', type: 'currency' },
    ],
  },
  {
    key: 'party-outstanding-aging',
    labelKey: 'reports.partyOutstandingAging',
    descKey: 'reports.desc.partyOutstandingAging',
    category: REPORT_CATEGORIES.WHOLESALE,
    needsDateRange: false,
    icon: '⏳',
    columns: [
      { key: 'name', labelKey: 'reports.columns.partyName', type: 'text' },
      { key: 'outstanding_amount', labelKey: 'reports.columns.outstandingAmount', type: 'currency' },
      { key: 'bucket_0_30', labelKey: 'reports.columns.days0_30', type: 'currency' },
      { key: 'bucket_31_60', labelKey: 'reports.columns.days31_60', type: 'currency' },
      { key: 'bucket_61_90', labelKey: 'reports.columns.days61_90', type: 'currency' },
      { key: 'bucket_90_plus', labelKey: 'reports.columns.days90plus', type: 'currency' },
    ],
  },
  {
    key: 'collection-report',
    labelKey: 'reports.collectionReport',
    descKey: 'reports.desc.collectionReport',
    category: REPORT_CATEGORIES.WHOLESALE,
    needsDateRange: true,
    icon: '💰',
    columns: [
      { key: 'receipt_date', labelKey: 'reports.columns.date', type: 'date' },
      { key: 'receipt_no', labelKey: 'reports.columns.invoiceNo', type: 'text' },
      { key: 'party_name', labelKey: 'reports.columns.partyName', type: 'text' },
      { key: 'payment_mode', labelKey: 'reports.columns.paymentMode', type: 'text' },
      { key: 'amount', labelKey: 'reports.columns.amount', type: 'currency' },
    ],
  },
  {
    key: 'wholesale-gstr1',
    labelKey: 'reports.wholesaleGSTR1',
    descKey: 'reports.desc.wholesaleGSTR1',
    category: REPORT_CATEGORIES.WHOLESALE,
    needsDateRange: true,
    icon: '🧾',
    columns: [
      { key: 'party_name', labelKey: 'reports.columns.partyName', type: 'text' },
      { key: 'gstin', labelKey: 'reports.columns.gstin', type: 'text' },
      { key: 'invoice_no', labelKey: 'reports.columns.invoiceNo', type: 'text' },
      { key: 'invoice_date', labelKey: 'reports.columns.date', type: 'date' },
      { key: 'taxable_value', labelKey: 'reports.columns.taxableValue', type: 'currency' },
      { key: 'cgst', labelKey: 'reports.columns.cgst', type: 'currency' },
      { key: 'sgst', labelKey: 'reports.columns.sgst', type: 'currency' },
      { key: 'igst', labelKey: 'reports.columns.igst', type: 'currency' },
      { key: 'total', labelKey: 'reports.columns.amount', type: 'currency' },
    ],
  },
  {
    key: 'salesman-performance',
    labelKey: 'reports.salesmanPerformance',
    descKey: 'reports.desc.salesmanPerformance',
    category: REPORT_CATEGORIES.WHOLESALE,
    needsDateRange: true,
    icon: '👤',
    columns: [
      { key: 'salesman_name', labelKey: 'reports.columns.salesmanName', type: 'text' },
      { key: 'invoice_count', labelKey: 'reports.columns.totalBills', type: 'number' },
      { key: 'total_sales', labelKey: 'reports.columns.totalSales', type: 'currency' },
      { key: 'total_collection', labelKey: 'reports.columns.totalCollection', type: 'currency' },
    ],
  },
  {
    key: 'wholesale-gstr-cdn',
    labelKey: 'reports.wholesaleGSTRCDN',
    descKey: 'reports.desc.wholesaleGSTRCDN',
    category: REPORT_CATEGORIES.WHOLESALE,
    needsDateRange: true,
    icon: '↩️',
    columns: [
      { key: 'note_no', labelKey: 'reports.columns.noteNo', type: 'text' },
      { key: 'note_date', labelKey: 'reports.columns.date', type: 'date' },
      { key: 'original_invoice_no', labelKey: 'reports.columns.originalInvoice', type: 'text' },
      { key: 'party_name', labelKey: 'reports.columns.partyName', type: 'text' },
      { key: 'gstin', labelKey: 'reports.columns.gstin', type: 'text' },
      { key: 'taxable_value', labelKey: 'reports.columns.taxableValue', type: 'currency' },
      { key: 'cgst', labelKey: 'reports.columns.cgst', type: 'currency' },
      { key: 'sgst', labelKey: 'reports.columns.sgst', type: 'currency' },
      { key: 'igst', labelKey: 'reports.columns.igst', type: 'currency' },
      { key: 'note_value', labelKey: 'reports.columns.amount', type: 'currency' },
    ],
  },
  {
    key: 'party-statement',
    labelKey: 'reports.partyStatement',
    descKey: 'reports.desc.partyStatement',
    category: REPORT_CATEGORIES.WHOLESALE,
    needsDateRange: true,
    needsPartySelect: true,
    icon: '📋',
    columns: [
      { key: 'entry_date', labelKey: 'reports.columns.date', type: 'date' },
      { key: 'ref_no', labelKey: 'reports.columns.invoiceNo', type: 'text' },
      { key: 'type', labelKey: 'reports.columns.type', type: 'text' },
      { key: 'debit', labelKey: 'reports.columns.debit', type: 'currency' },
      { key: 'credit', labelKey: 'reports.columns.credit', type: 'currency' },
      { key: 'running_balance', labelKey: 'reports.columns.balance', type: 'currency' },
    ],
  },
];

/**
 * Look up a report config by key.
 * @param {string} key
 * @returns {object|undefined}
 */
export function getReportConfig(key) {
  return REPORT_TYPES.find((r) => r.key === key);
}

/**
 * Group report types by category.
 * @returns {Record<string, object[]>}
 */
export function getReportsByCategory() {
  return REPORT_TYPES.reduce((acc, report) => {
    if (!acc[report.category]) acc[report.category] = [];
    acc[report.category].push(report);
    return acc;
  }, {});
}
