import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';
import { formatDateTime } from '@/utils/date';
import PaymentModeBadge from './PaymentModeBadge';

export default function BillCard({ bill, onClick }) {
  const { t } = useTranslation();

  return (
    <button
      onClick={onClick}
      className="card p-3 w-full text-left flex flex-col gap-1.5 active:bg-neutral-surface/80"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="text-sm font-semibold text-neutral-text truncate block">
            {bill.customer_name || t('pos.walkIn')}
          </span>
          <p className="text-xs text-neutral-muted">
            {bill.local_invoice_no || bill.invoice_no}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-sm font-semibold text-neutral-text">
            {formatCurrency(bill.net_amount || 0)}
          </span>
          <PaymentModeBadge mode={bill.payment_mode} />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-neutral-muted">
        <span>{formatDateTime(bill.sale_date || bill.created_at)}</span>
        {bill.is_return === 1 && (
          <span className="text-danger text-[10px] font-medium uppercase">
            {t('pos.returnTag')}
          </span>
        )}
      </div>
    </button>
  );
}
