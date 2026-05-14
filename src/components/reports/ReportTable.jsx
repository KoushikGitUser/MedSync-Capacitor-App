import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';

/**
 * Format a single cell value by column type.
 * Currency values in DB are stored as paise.
 */
function formatCell(value, type) {
  if (value === null || value === undefined) return '—';
  switch (type) {
    case 'currency':
      return formatCurrency(value);
    case 'date':
      return formatDate(value);
    case 'number':
      return Number(value).toLocaleString('en-IN');
    default:
      return String(value);
  }
}

/** Skeleton row for loading state. */
function SkeletonRow({ colCount }) {
  return (
    <tr>
      {Array.from({ length: colCount }).map((_, i) => (
        <td key={i} className="px-3 py-2">
          <div className="h-4 bg-neutral-100 rounded animate-pulse w-3/4" />
        </td>
      ))}
    </tr>
  );
}

/**
 * Scrollable report data table.
 *
 * @param {Array<{ key, labelKey, type }>} columns
 * @param {Array<object>} rows
 * @param {boolean} isLoading
 */
export default function ReportTable({ columns, rows, isLoading }) {
  const { t } = useTranslation();

  return (
    <div className="overflow-x-auto rounded-lg border border-neutral-border bg-white">
      {!isLoading && rows.length > 0 && (
        <p className="text-xs text-neutral-muted px-3 pt-2">
          {t('reports.rowCount', { count: rows.length })}
        </p>
      )}

      <table className="min-w-max w-full text-sm">
        <thead>
          <tr className="bg-neutral-50 border-b border-neutral-border">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-3 py-2 text-xs font-semibold text-neutral-muted uppercase tracking-wide whitespace-nowrap ${
                  col.type === 'currency' || col.type === 'number' ? 'text-right' : 'text-left'
                }`}
              >
                {t(col.labelKey)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-border">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <SkeletonRow key={i} colCount={columns.length} />
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-3 py-10 text-center text-neutral-muted text-sm"
              >
                {t('reports.noData')}
              </td>
            </tr>
          ) : (
            rows.map((row, i) => (
              <tr key={i} className="hover:bg-neutral-50 transition-colors">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-3 py-2 whitespace-nowrap text-neutral-text ${
                      col.type === 'currency' || col.type === 'number' ? 'text-right tabular-nums' : 'text-left'
                    }`}
                  >
                    {formatCell(row[col.key], col.type)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
