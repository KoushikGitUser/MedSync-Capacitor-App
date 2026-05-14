import { paiseToRupee } from './money';
import { formatDate } from './date';

/**
 * Format a cell value based on column type.
 * Currency values in the DB are stored as paise (integers).
 */
function formatCell(value, type) {
  if (value === null || value === undefined) return '';
  switch (type) {
    case 'currency':
      return paiseToRupee(value).toFixed(2);
    case 'date':
      return formatDate(value);
    case 'number':
      return String(value);
    default:
      return String(value);
  }
}

/**
 * Escape a CSV cell — wrap in quotes if it contains a comma, quote, or newline.
 */
function escapeCell(value) {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Build a CSV string from column configs and data rows, then trigger a browser download.
 *
 * @param {string} filename - Download filename (without .csv extension).
 * @param {Array<{ key: string, labelKey: string, type: string }>} columns
 * @param {Array<object>} rows
 * @param {Function} t - i18n translate function for column headers.
 */
export function exportCSV(filename, columns, rows, t) {
  // Header row — use translated labels if t is provided, otherwise fall back to key
  const headers = columns.map((col) => escapeCell(t ? t(col.labelKey) : col.labelKey));
  const headerRow = headers.join(',');

  // Data rows
  const dataRows = rows.map((row) => {
    return columns
      .map((col) => escapeCell(formatCell(row[col.key], col.type)))
      .join(',');
  });

  const csvContent = [headerRow, ...dataRows].join('\n');
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
