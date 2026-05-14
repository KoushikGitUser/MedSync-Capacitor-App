import { useTranslation } from 'react-i18next';

const FILTERS = [
  { key: 'all', label: 'purchases.filters.all' },
  { key: 'unpaid', label: 'purchases.filters.unpaid' },
  { key: 'partial', label: 'purchases.filters.partial' },
  { key: 'paid', label: 'purchases.filters.paid' },
  { key: 'returns', label: 'purchases.filters.returns' },
  { key: 'orders', label: 'purchases.filters.orders' },
];

export default function PurchaseFilterTabs({ activeFilter, onFilterChange }) {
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
