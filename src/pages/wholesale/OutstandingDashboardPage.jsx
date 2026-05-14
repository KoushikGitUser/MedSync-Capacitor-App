import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import collectionService from '@/services/collection.service';
import { formatCurrency } from '@/utils/money';
import CategoryBadge from '@/components/wholesale/CategoryBadge';

function AgingBucket({ label, amount, colorClass }) {
  return (
    <div className="card p-3 text-center">
      <p className="text-[10px] text-neutral-muted mb-1">{label}</p>
      <p className={`text-sm font-bold font-mono ${colorClass}`}>{formatCurrency(amount)}</p>
    </div>
  );
}

export default function OutstandingDashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [agingData, setAgingData] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    collectionService.getAgingReport().then((data) => {
      setAgingData(data || []);
      setIsLoading(false);
    }).catch((err) => {
      console.error('[OutstandingDashboardPage] load:', err);
      setIsLoading(false);
      showToast({ message: t('toast.loadFailed'), type: 'error' });
    });
  }, [showToast, t]);

  const totalReceivable = agingData.reduce((s, r) => s + (r.outstanding_amount || 0), 0);
  const bucket0_30 = agingData.reduce((s, r) => s + (r.bucket_0_30 || 0), 0);
  const bucket31_60 = agingData.reduce((s, r) => s + (r.bucket_31_60 || 0), 0);
  const bucket61_90 = agingData.reduce((s, r) => s + (r.bucket_61_90 || 0), 0);
  const bucket90plus = agingData.reduce((s, r) => s + (r.bucket_90_plus || 0), 0);
  const overdueCount = agingData.filter((r) => (r.bucket_31_60 + r.bucket_61_90 + r.bucket_90_plus) > 0).length;

  if (isLoading) {
    return <div className="p-4 text-neutral-muted text-sm">{t('common.loading')}</div>;
  }

  return (
    <div className="p-4 pb-24">
      <BackButton className="mb-3" />

      <h1 className="text-lg font-semibold text-neutral-text mb-4">{t('wholesale.outstandingDashboard')}</h1>

      {/* Total Receivable */}
      <div className="card p-4 mb-4 bg-primary/5 border-primary/20">
        <p className="text-xs text-neutral-muted mb-1">{t('wholesale.totalReceivable')}</p>
        <p className="text-2xl font-bold font-mono text-primary">{formatCurrency(totalReceivable)}</p>
        {overdueCount > 0 && (
          <p className="text-xs text-danger mt-1">{overdueCount} {t('wholesale.partiesOverdue')}</p>
        )}
      </div>

      {/* Aging Buckets */}
      <h2 className="text-sm font-semibold text-neutral-text mb-2">{t('wholesale.agingAnalysis')}</h2>
      <div className="grid grid-cols-2 gap-2 mb-4">
        <AgingBucket label="0-30 Days" amount={bucket0_30} colorClass="text-green-600" />
        <AgingBucket label="31-60 Days" amount={bucket31_60} colorClass="text-amber-600" />
        <AgingBucket label="61-90 Days" amount={bucket61_90} colorClass="text-orange-600" />
        <AgingBucket label="90+ Days" amount={bucket90plus} colorClass="text-danger" />
      </div>

      {/* Top Debtors */}
      <h2 className="text-sm font-semibold text-neutral-text mb-2">{t('wholesale.topDebtors')}</h2>
      {agingData.length === 0 ? (
        <div className="card p-6 text-center text-neutral-muted text-sm">{t('common.noData')}</div>
      ) : (
        <div className="flex flex-col gap-2">
          {agingData.slice(0, 10).map((row) => (
            <button
              key={row.id}
              onClick={() => navigate(`/wholesale/parties/${row.id}`)}
              className="card p-3 text-left w-full"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold text-neutral-text">{row.name}</p>
                    <CategoryBadge category={row.category} />
                  </div>
                  {row.phone && <p className="text-xs text-neutral-muted">{row.phone}</p>}
                </div>
                <div className="text-right">
                  <p className="text-sm font-mono font-bold text-danger">{formatCurrency(row.outstanding_amount)}</p>
                  {row.bucket_90_plus > 0 && (
                    <p className="text-[10px] text-danger">90+ days: {formatCurrency(row.bucket_90_plus)}</p>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Actions */}
      <div className="mt-4 flex gap-3">
        <button
          onClick={() => navigate('/wholesale/parties')}
          className="flex-1 px-4 py-2.5 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text bg-white"
        >
          {t('wholesale.viewAllParties')}
        </button>
        <button
          onClick={() => navigate('/wholesale/receipts/new')}
          className="btn-primary flex-1 text-sm"
        >
          + {t('wholesale.recordPayment')}
        </button>
      </div>
    </div>
  );
}
