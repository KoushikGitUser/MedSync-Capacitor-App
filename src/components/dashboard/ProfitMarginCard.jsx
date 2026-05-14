import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

export default function ProfitMarginCard({ data, isLoading }) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="card p-4 animate-pulse">
        <div className="h-3 bg-neutral-surface rounded w-32 mb-3" />
        <div className="h-5 bg-neutral-surface rounded w-40 mb-2" />
        <div className="h-2 bg-neutral-surface rounded w-full mb-1" />
        <div className="h-3 bg-neutral-surface rounded w-20" />
      </div>
    );
  }

  const { revenue = 0, cost = 0, profit = 0 } = data || {};
  const marginPct = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;
  const fillPct = Math.min(100, Math.max(0, marginPct));
  const color = marginPct >= 20 ? '#2E7D32' : marginPct >= 10 ? '#E65100' : '#C62828';

  return (
    <div className="card p-4">
      <p className="text-xs font-semibold text-neutral-text mb-3">{t('dashboard.profitMargin')}</p>

      <div className="flex justify-between text-xs text-neutral-muted mb-2">
        <span>{t('dashboard.revenue')}: <span className="font-semibold text-neutral-text">{formatCurrency(revenue)}</span></span>
        <span>{t('dashboard.cost')}: <span className="font-semibold text-neutral-text">{formatCurrency(cost)}</span></span>
      </div>

      <div className="h-2 bg-neutral-surface rounded-full overflow-hidden mb-1.5">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${fillPct}%`, backgroundColor: color }}
        />
      </div>

      <div className="flex justify-between items-center">
        <p className="text-xs text-neutral-muted">{t('dashboard.marginPercent')}</p>
        <p className="text-sm font-bold" style={{ color }}>{marginPct}%</p>
      </div>
    </div>
  );
}
