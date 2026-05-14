import { useTranslation } from 'react-i18next';

/**
 * Date-range picker for reports.
 * Renders two date inputs: From and To.
 */
export default function ReportDateRange({ dateFrom, dateTo, onChange }) {
  const { t } = useTranslation();

  function handleFrom(e) {
    onChange(e.target.value, dateTo);
  }

  function handleTo(e) {
    onChange(dateFrom, e.target.value);
  }

  return (
    <div className="flex flex-wrap items-center gap-3 bg-white border border-neutral-border rounded-lg p-3">
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-neutral-text whitespace-nowrap">
          {t('reports.from')}
        </label>
        <input
          type="date"
          value={dateFrom}
          max={dateTo}
          onChange={handleFrom}
          className="border border-neutral-border rounded-md px-2 py-1 text-sm text-neutral-text focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium text-neutral-text whitespace-nowrap">
          {t('reports.to')}
        </label>
        <input
          type="date"
          value={dateTo}
          min={dateFrom}
          max={new Date().toISOString().slice(0, 10)}
          onChange={handleTo}
          className="border border-neutral-border rounded-md px-2 py-1 text-sm text-neutral-text focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </div>
    </div>
  );
}
