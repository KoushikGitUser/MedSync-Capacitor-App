import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';
import DeltaBadge from './DeltaBadge';
import Sparkline from './Sparkline';
import PaymentDonutChart from './PaymentDonutChart';
import MonthlySalesChart from './MonthlySalesChart';

export default function SaleSummaryCard({ summary, yesterdaySummary, weeklyData, monthlySales, chartPeriod, comparisonLabel, isLoading }) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <div className="card p-4 animate-pulse">
        <div className="h-3 bg-neutral-surface rounded w-24 mb-2" />
        <div className="h-8 bg-neutral-surface rounded w-40 mb-1" />
        <div className="h-3 bg-neutral-surface rounded w-28 mb-3" />
        <div className="flex gap-3 mb-3">
          <div className="h-3 bg-neutral-surface rounded w-16" />
          <div className="h-3 bg-neutral-surface rounded w-16" />
        </div>
        <div className="h-20 bg-neutral-surface rounded mb-3" />
        <div className="h-8 bg-neutral-surface rounded mb-3" />
        <div className="h-[80px] bg-neutral-surface rounded" />
      </div>
    );
  }

  return (
    <div className="card p-4">
      <p className="text-xs text-neutral-muted mb-1">{t('dashboard.todaySales')}</p>
      <p className="text-3xl font-bold text-primary mb-1">
        {formatCurrency(summary.total_sales || 0)}
      </p>

      <div className="mb-2">
        <DeltaBadge today={summary.total_sales || 0} yesterday={yesterdaySummary?.total_sales || 0} periodLabel={comparisonLabel} />
      </div>

      <div className="flex items-center gap-4 text-xs text-neutral-muted mb-3">
        <span>
          <span className="font-semibold text-neutral-text">{summary.bill_count || 0}</span>
          {' '}{t('dashboard.totalBills')}
        </span>
        {(summary.return_count || 0) > 0 && (
          <span>
            <span className="font-semibold text-danger">{summary.return_count}</span>
            {' '}{t('dashboard.totalReturns')}
          </span>
        )}
      </div>

      <PaymentDonutChart summary={summary} />

      <div className="mb-3">
        <p className="text-[10px] text-neutral-muted mb-1">{t('dashboard.weekTrend')}</p>
        <Sparkline data={weeklyData} />
      </div>

      <div>
        <p className="text-[10px] text-neutral-muted mb-1">{t('dashboard.daysTrend', { days: chartPeriod || 30 })}</p>
        <MonthlySalesChart data={monthlySales} />
      </div>
    </div>
  );
}
