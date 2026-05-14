import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getReportsByCategory, REPORT_CATEGORIES } from '@/constants/report-types';
import usePharmacyStore from '@/stores/pharmacyStore';

const PRIMARY_REPORT_KEYS = ['daily-sales', 'gstr1', 'schedule-h1'];

const RETAILER_CATEGORIES = [
  REPORT_CATEGORIES.SALES,
  REPORT_CATEGORIES.PURCHASE,
  REPORT_CATEGORIES.INVENTORY,
  REPORT_CATEGORIES.GST,
  REPORT_CATEGORIES.OUTSTANDING,
];

const WHOLESALER_CATEGORIES = [
  REPORT_CATEGORIES.WHOLESALE,
  REPORT_CATEGORIES.INVENTORY,
  REPORT_CATEGORIES.GST,
  REPORT_CATEGORIES.OUTSTANDING,
];

const BOTH_CATEGORIES = [
  REPORT_CATEGORIES.SALES,
  REPORT_CATEGORIES.PURCHASE,
  REPORT_CATEGORIES.WHOLESALE,
  REPORT_CATEGORIES.INVENTORY,
  REPORT_CATEGORIES.GST,
  REPORT_CATEGORIES.OUTSTANDING,
];

function ReportButton({ report, onClick }) {
  const { t } = useTranslation();
  return (
    <button
      onClick={onClick}
      className="card flex items-center gap-3 text-left active:scale-[0.98] transition-transform"
    >
      <span className="text-2xl flex-shrink-0">{report.icon}</span>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-neutral-text text-sm leading-tight">
          {t(report.labelKey)}
        </p>
        <p className="text-xs text-neutral-muted mt-0.5 line-clamp-1">
          {t(report.descKey)}
        </p>
      </div>
      <svg
        className="w-4 h-4 text-neutral-muted flex-shrink-0"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
      </svg>
    </button>
  );
}

export default function ReportsMenuPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const entityType = usePharmacyStore((s) => s.pharmacy?.entity_type || 'retailer');
  const byCategory = getReportsByCategory();
  const [showAll, setShowAll] = useState(false);

  const CATEGORY_ORDER = entityType === 'wholesaler'
    ? WHOLESALER_CATEGORIES
    : entityType === 'both'
      ? BOTH_CATEGORIES
      : RETAILER_CATEGORIES;

  // Collect all reports in category order
  const allReports = CATEGORY_ORDER.flatMap((cat) => byCategory[cat] || []);
  const primaryReports = allReports.filter((r) => PRIMARY_REPORT_KEYS.includes(r.key));
  const secondaryReports = allReports.filter((r) => !PRIMARY_REPORT_KEYS.includes(r.key));

  return (
    <div className="p-4 pb-safe-bottom">
      <h1 className="text-xl font-semibold text-neutral-text mb-4">
        {t('reports.title')}
      </h1>

      <div className="flex flex-col gap-2">
        {primaryReports.map((report) => (
          <ReportButton key={report.key} report={report} onClick={() => navigate(`/reports/${report.key}`)} />
        ))}

        {!showAll && secondaryReports.length > 0 && (
          <button
            onClick={() => setShowAll(true)}
            className="text-sm font-medium text-primary text-center py-2"
          >
            {t('reports.allReports', { count: secondaryReports.length })} ›
          </button>
        )}

        {showAll && secondaryReports.length > 0 && (
          <>
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-muted mt-2">
              {t('reports.moreReports')}
            </p>
            {secondaryReports.map((report) => (
              <ReportButton key={report.key} report={report} onClick={() => navigate(`/reports/${report.key}`)} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
