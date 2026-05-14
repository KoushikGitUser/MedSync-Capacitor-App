import { useTranslation } from 'react-i18next';

const FILTERS = [
  { key: 'all', label: 'inventory.filters.all' },
  { key: 'low_stock', label: 'inventory.filters.lowStock' },
  { key: 'expiring', label: 'inventory.filters.expiring' },
  { key: 'expired', label: 'inventory.filters.expired' },
  { key: 'dead_stock', label: 'inventory.filters.deadStock' },
];

export default function InventoryFilterTabs({ activeFilter, onFilterChange }) {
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
