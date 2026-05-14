import { useTranslation } from 'react-i18next';
import CurrencyInput from '@/components/common/CurrencyInput';
import PaymentStatusBadge from './PaymentStatusBadge';
import { formatCurrency } from '@/utils/money';

const PAYMENT_MODES = [
  { value: 'cash',   label: 'Cash' },
  { value: 'upi',    label: 'UPI' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'credit', label: 'Credit' },
];

export default function PurchaseSummaryFooter({
  subtotal,
  totalDiscount,
  taxableTotal,
  gstBreakdown = [],
  billDiscountType = 'percent',
  billDiscountValue = 0,
  billDiscountAmount = 0,
  onBillDiscountChange,
  onBillDiscountTypeChange,
  grandTotal,
  paymentAmount,
  paymentMode = 'cash',
  paymentStatus,
  onPaymentChange,
  onPaymentModeChange,
  onSave,
  isSaving,
  disabled,
}) {
  const { t } = useTranslation();
  const isCredit = paymentMode === 'credit';

  const handleModeChange = (mode) => {
    onPaymentModeChange(mode);
    if (mode === 'credit') onPaymentChange(0);
  };

  return (
    <div className="sticky bottom-0 left-0 right-0 bg-white border-t border-neutral-border p-3 flex flex-col gap-2 shadow-lg">
      {/* Summary rows */}
      <div className="flex flex-col gap-1 text-xs">
        {/* Gross */}
        <div className="flex justify-between">
          <span className="text-neutral-muted">Gross Amount</span>
          <span className="font-mono">{formatCurrency(subtotal)}</span>
        </div>
        {/* Discount */}
        {totalDiscount > 0 && (
          <div className="flex justify-between">
            <span className="text-neutral-muted">Less: {t('purchases.totalDiscount')}</span>
            <span className="font-mono text-danger">− {formatCurrency(totalDiscount)}</span>
          </div>
        )}
        {/* Taxable */}
        <div className="flex justify-between pb-1 border-b border-neutral-border/30">
          <span className="text-neutral-muted">Taxable Amount</span>
          <span className="font-mono">{formatCurrency(taxableTotal)}</span>
        </div>
        {/* GST slabs */}
        {gstBreakdown.map((g) => (
          <div key={g.slab} className="flex justify-between">
            <span className="text-neutral-muted">GST @ {g.slab}%</span>
            <span className="font-mono">+ {formatCurrency(g.amount)}</span>
          </div>
        ))}
        {/* Bill-level discount */}
        <div className="flex items-center gap-1.5 pt-1 border-t border-neutral-border/30">
          <span className="text-neutral-muted flex-1">Bill Discount</span>
          <div className="flex rounded overflow-hidden border border-neutral-border">
            <button
              type="button"
              onClick={() => onBillDiscountTypeChange?.('percent')}
              className={`px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${billDiscountType === 'percent' ? 'bg-primary text-white' : 'text-neutral-muted bg-white'}`}
            >
              %
            </button>
            <button
              type="button"
              onClick={() => onBillDiscountTypeChange?.('flat')}
              className={`px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${billDiscountType === 'flat' ? 'bg-primary text-white' : 'text-neutral-muted bg-white'}`}
            >
              ₹
            </button>
          </div>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step={billDiscountType === 'percent' ? '0.01' : '1'}
            value={billDiscountValue || ''}
            onChange={(e) => onBillDiscountChange?.(parseFloat(e.target.value) || 0)}
            className="w-14 text-right text-xs border border-neutral-border rounded px-1 py-0.5"
            placeholder="0"
          />
          {billDiscountAmount > 0 && (
            <span className="font-mono text-danger">-{formatCurrency(billDiscountAmount)}</span>
          )}
        </div>
        <div className="flex justify-between font-semibold text-sm text-neutral-text pt-1 border-t border-neutral-border/50">
          <span>{t('purchases.grandTotal')}</span>
          <span className="font-mono">{formatCurrency(grandTotal)}</span>
        </div>
      </div>

      {/* Payment mode tabs */}
      <div className="flex gap-1">
        {PAYMENT_MODES.map((mode) => (
          <button
            key={mode.value}
            type="button"
            onClick={() => handleModeChange(mode.value)}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              paymentMode === mode.value
                ? 'bg-primary text-white border-primary'
                : 'bg-white text-neutral-muted border-neutral-border hover:border-primary/50'
            }`}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {/* Payment amount + Pay in Full + Status */}
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <CurrencyInput
            value={paymentAmount}
            onChange={onPaymentChange}
            label={t('purchases.paymentAmount')}
            disabled={isCredit}
          />
        </div>
        {!isCredit && (
          <button
            type="button"
            onClick={() => onPaymentChange(grandTotal)}
            disabled={grandTotal <= 0}
            className="pb-1 text-xs font-semibold text-primary whitespace-nowrap disabled:opacity-40"
          >
            Pay in Full
          </button>
        )}
        <div className="pb-1">
          <PaymentStatusBadge status={paymentStatus} />
        </div>
      </div>

      {/* Save button */}
      <button
        type="button"
        onClick={onSave}
        disabled={isSaving || disabled}
        className="btn-primary w-full text-sm font-semibold py-2.5"
      >
        {isSaving ? t('common.loading') : t('common.save')}
      </button>
    </div>
  );
}
