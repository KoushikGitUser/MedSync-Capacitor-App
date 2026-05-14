import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';
import PaymentStatusBadge from './PaymentStatusBadge';

export default function PurchaseCard({ purchase, onClick }) {
  return (
    <button
      onClick={onClick}
      className="card p-3 w-full text-left flex flex-col gap-1.5 active:bg-neutral-surface/80"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="text-sm font-semibold text-neutral-text truncate block">
            {purchase.supplier_name || '-'}
          </span>
          <p className="text-xs text-neutral-muted">
            {purchase.invoice_no}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="text-sm font-semibold text-neutral-text">
            {formatCurrency(purchase.net_amount || 0)}
          </span>
          <PaymentStatusBadge status={purchase.payment_status} />
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-neutral-muted">
        <span>{formatDate(purchase.invoice_date)}</span>
        {purchase.is_return === 1 && (
          <span className="text-danger text-[10px] font-medium uppercase">Return</span>
        )}
      </div>
    </button>
  );
}
