import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

export default function MonthToDateCard({ data, isLoading }) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="card p-4 animate-pulse">
        <div className="h-3 bg-neutral-surface rounded w-32 mb-3" />
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => <div key={i} className="h-10 bg-neutral-surface rounded" />)}
        </div>
        <div className="h-3 bg-neutral-surface rounded w-40 mt-2" />
      </div>
    );
  }

  const { bills_mtd = 0, revenue_mtd = 0, avg_bill = 0, bills_lm_same = 0, revenue_lm_same = 0 } = data || {};

  const revenueChange = revenue_lm_same > 0
    ? Math.round(((revenue_mtd - revenue_lm_same) / revenue_lm_same) * 100)
    : null;
  const ahead = revenueChange !== null && revenueChange >= 0;
  const changeColor = revenueChange === null ? 'text-neutral-muted' : ahead ? 'text-success' : 'text-danger';
  const changeLabel = revenueChange === null
    ? null
    : ahead
      ? `↑ ${revenueChange}% ${t('dashboard.aheadOfLastMonth')}`
      : `↓ ${Math.abs(revenueChange)}% ${t('dashboard.behindLastMonth')}`;

  return (
    <div className="card p-4">
      <p className="text-xs font-semibold text-neutral-text mb-3">{t('dashboard.monthToDate')}</p>

      <div className="grid grid-cols-3 gap-2 mb-2">
        <div className="bg-neutral-surface rounded-lg p-2 text-center">
          <p className="text-[10px] text-neutral-muted leading-tight">{t('dashboard.billsThisMonth')}</p>
          <p className="text-base font-bold text-neutral-text mt-0.5">{bills_mtd}</p>
        </div>
        <div className="bg-neutral-surface rounded-lg p-2 text-center">
          <p className="text-[10px] text-neutral-muted leading-tight">{t('dashboard.revenue')}</p>
          <p className="text-sm font-bold text-neutral-text mt-0.5">{formatCurrency(revenue_mtd)}</p>
        </div>
        <div className="bg-neutral-surface rounded-lg p-2 text-center">
          <p className="text-[10px] text-neutral-muted leading-tight">{t('dashboard.avgBill')}</p>
          <p className="text-sm font-bold text-neutral-text mt-0.5">{formatCurrency(avg_bill)}</p>
        </div>
      </div>

      {changeLabel && (
        <p className={`text-xs font-medium ${changeColor}`}>{changeLabel}</p>
      )}
    </div>
  );
}
