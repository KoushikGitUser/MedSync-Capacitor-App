import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';
import ExpiryBadge from './ExpiryBadge';

export default function StockSummaryCard({ summary }) {
  const { t } = useTranslation();

  if (!summary) return null;

  return (
    <div className="card p-3 grid grid-cols-2 gap-3">
      <div>
        <p className="text-xs text-neutral-muted">{t('medicines.totalStock')}</p>
        <p className="text-sm font-semibold text-neutral-text">{summary.totalStock}</p>
      </div>
      <div>
        <p className="text-xs text-neutral-muted">{t('medicines.activeBatches')}</p>
        <p className="text-sm font-semibold text-neutral-text">{summary.batchCount}</p>
      </div>
      <div>
        <p className="text-xs text-neutral-muted">{t('medicines.avgPurchasePrice')}</p>
        <p className="text-sm font-semibold text-neutral-text">
          {summary.avgPurchasePrice ? formatCurrency(summary.avgPurchasePrice) : '-'}
        </p>
      </div>
      <div>
        <p className="text-xs text-neutral-muted">{t('medicines.nearestExpiry')}</p>
        <div className="mt-0.5">
          {summary.nearestExpiry ? (
            <ExpiryBadge expiryDate={summary.nearestExpiry} />
          ) : (
            <span className="text-sm text-neutral-muted">-</span>
          )}
        </div>
      </div>
    </div>
  );
}
