import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

export default function InventorySummaryCards({ summary, isLoading }) {
  const { t } = useTranslation();

  if (isLoading || !summary) {
    return (
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card p-3 animate-pulse">
            <div className="h-3 bg-neutral-surface rounded w-16 mb-2" />
            <div className="h-5 bg-neutral-surface rounded w-12" />
          </div>
        ))}
      </div>
    );
  }

  const cards = [
    {
      label: t('inventory.totalMedicines'),
      value: summary.total_medicines || 0,
      color: 'text-primary',
    },
    {
      label: t('inventory.stockValueCost'),
      value: formatCurrency(summary.stock_value_cost || 0),
      color: 'text-neutral-text',
    },
    {
      label: t('inventory.stockValueMRP'),
      value: formatCurrency(summary.stock_value_mrp || 0),
      color: 'text-success',
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-2">
      {cards.map((card) => (
        <div key={card.label} className="card p-3">
          <p className="text-[10px] text-neutral-muted leading-tight mb-1">{card.label}</p>
          <p className={`text-sm font-bold ${card.color}`}>{card.value}</p>
        </div>
      ))}
    </div>
  );
}
