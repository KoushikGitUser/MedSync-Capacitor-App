import { useMemo } from 'react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function lastDayOfMonth(year, month) {
  // month is 1-indexed; new Date(year, month, 0) gives last day of previous month
  return new Date(year, month, 0).getDate();
}

/**
 * Month + Year picker that stores a full YYYY-MM-DD value (last day of selected month).
 * Medicine expiry dates are always month/year — e.g. "03/2027" means valid through 31 Mar 2027.
 *
 * Props:
 *   value    — YYYY-MM-DD string or ''
 *   onChange — called with YYYY-MM-DD (last day of month) or '' when cleared
 *   label    — optional label text
 *   className
 */
export default function MonthYearPicker({ value, onChange, label, className = '' }) {
  const currentYear = new Date().getFullYear();
  // Show current year through 10 years ahead
  const years = useMemo(
    () => Array.from({ length: 11 }, (_, i) => currentYear + i),
    [currentYear],
  );

  const selectedMonth = value ? parseInt(value.slice(5, 7), 10) : '';  // 1–12 or ''
  const selectedYear  = value ? parseInt(value.slice(0, 4), 10) : '';  // YYYY or ''

  const emit = (month, year) => {
    if (!month || !year) { onChange(''); return; }
    const day = lastDayOfMonth(year, month);
    onChange(
      `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    );
  };

  const handleMonth = (e) => {
    const month = parseInt(e.target.value, 10) || '';
    emit(month, selectedYear || currentYear);
  };

  const handleYear = (e) => {
    const year = parseInt(e.target.value, 10) || '';
    emit(selectedMonth || 1, year);
  };

  return (
    <div className={className}>
      {label && (
        <label className="block text-[10px] text-neutral-muted mb-0.5">{label}</label>
      )}
      <div className="flex gap-1">
        <select
          value={selectedMonth}
          onChange={handleMonth}
          className="input-field text-sm flex-1 min-w-0 pr-1"
        >
          <option value="">MM</option>
          {MONTHS.map((m, i) => (
            <option key={i + 1} value={i + 1}>{m}</option>
          ))}
        </select>
        <select
          value={selectedYear}
          onChange={handleYear}
          className="input-field text-sm flex-1 min-w-0 pr-1"
        >
          <option value="">YYYY</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
