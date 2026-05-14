import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

export default function CustomerCreditCard({ data, isLoading }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="card p-4 animate-pulse">
        <div className="h-3 bg-neutral-surface rounded w-36 mb-2" />
        <div className="h-6 bg-neutral-surface rounded w-28" />
      </div>
    );
  }

  const { count = 0, total = 0 } = data || {};
  if (total === 0) return null;

  return (
    <button
      onClick={() => navigate('/reports/customer-outstanding')}
      className="card p-4 w-full text-left active:scale-[0.98] transition-transform"
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold text-neutral-text mb-0.5">{t('dashboard.customerCredit')}</p>
          <p className="text-xl font-bold text-danger font-mono">{formatCurrency(total)}</p>
          <p className="text-[10px] text-neutral-muted mt-0.5">
            {t('dashboard.creditOutstanding', { count })}
          </p>
        </div>
        <svg className="w-5 h-5 text-neutral-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </div>
    </button>
  );
}
