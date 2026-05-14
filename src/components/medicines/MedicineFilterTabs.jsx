import { useTranslation } from 'react-i18next';

const FILTERS = [
  { key: 'all', label: 'medicines.filters.all' },
  { key: 'low_stock', label: 'medicines.filters.lowStock' },
  { key: 'expiring', label: 'medicines.filters.expiring' },
  { key: 'schedule_h', label: 'medicines.filters.scheduleH' },
  { key: 'schedule_h1', label: 'medicines.filters.scheduleH1' },
  { key: 'schedule_x', label: 'medicines.filters.scheduleX' },
];

export default function MedicineFilterTabs({ activeFilter, onFilterChange }) {
  const { t } = useTranslation();

  return (
    <div className="flex gap-1 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-hide">
      {FILTERS.map((f) => (
        <button
          key={f.key}
          onClick={() => onFilterChange(f.key)}
          className={`whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
            activeFilter === f.key
              ? 'bg-primary text-white'
              : 'bg-neutral-surface text-neutral-muted border border-neutral-border'
          }`}
        >
          {t(f.label)}
        </button>
      ))}
    </div>
  );
}
