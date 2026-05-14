import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';

const PAYMENT_MODES = ['credit', 'cash', 'upi', 'cheque'];

function PaymentModeBadge({ status }) {
  const colors = {
    paid: 'bg-green-100 text-green-700',
    partial: 'bg-amber-100 text-amber-700',
    unpaid: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${colors[status] || colors.unpaid}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export default function WholesaleInvoiceSummary({
  subtotal,
  totalDiscount,
  totalCGST,
  totalSGST,
  totalIGST,
  grandTotal,
  paymentMode,
  paymentStatus,
  onPaymentModeChange,
  onSave,
  isSaving,
  disabled,
}) {
  const { t } = useTranslation();

  return (
    <div className="sticky bottom-0 left-0 right-0 bg-white border-t border-neutral-border p-3 flex flex-col gap-2 shadow-lg">
      {/* Summary */}
      <div className="flex flex-col gap-1 text-xs">
        <div className="flex justify-between">
          <span className="text-neutral-muted">{t('wholesale.subtotal')}</span>
          <span className="font-mono">{formatCurrency(subtotal)}</span>
        </div>
        {totalDiscount > 0 && (
          <div className="flex justify-between">
            <span className="text-neutral-muted">{t('wholesale.totalDiscount')}</span>
            <span className="font-mono text-danger">-{formatCurrency(totalDiscount)}</span>
          </div>
        )}
        {totalCGST > 0 && (
          <div className="flex justify-between">
            <span className="text-neutral-muted">CGST</span>
            <span className="font-mono">{formatCurrency(totalCGST)}</span>
          </div>
        )}
        {totalSGST > 0 && (
          <div className="flex justify-between">
            <span className="text-neutral-muted">SGST</span>
            <span className="font-mono">{formatCurrency(totalSGST)}</span>
          </div>
        )}
        {totalIGST > 0 && (
          <div className="flex justify-between">
            <span className="text-neutral-muted">IGST</span>
            <span className="font-mono">{formatCurrency(totalIGST)}</span>
          </div>
        )}
        <div className="flex justify-between font-semibold text-sm text-neutral-text pt-1 border-t border-neutral-border/50">
          <span>{t('wholesale.grandTotal')}</span>
          <span className="font-mono">{formatCurrency(grandTotal)}</span>
        </div>
      </div>

      {/* Payment Mode */}
      <div>
        <p className="text-[10px] text-neutral-muted mb-1">{t('wholesale.paymentMode')}</p>
        <div className="flex gap-1">
          {PAYMENT_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onPaymentModeChange(mode)}
              className={`flex-1 py-1.5 rounded text-xs font-medium border transition-colors ${
                paymentMode === mode
                  ? 'bg-primary border-primary text-white'
                  : 'border-neutral-border text-neutral-muted bg-white'
              }`}
            >
              {t(`wholesale.${mode}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Status + Save */}
      <div className="flex items-center gap-2">
        <PaymentModeBadge status={paymentStatus} />
        <button
          type="button"
          onClick={onSave}
          disabled={isSaving || disabled}
          className="btn-primary flex-1 text-sm font-semibold py-2.5"
        >
          {isSaving ? t('common.loading') : t('common.save')}
        </button>
      </div>
    </div>
  );
}
