import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';
import { PAYMENT_MODES } from '@/constants/sales-options';

export default function PosSummaryFooter({
  subtotal,
  totalDiscount,
  billDiscountPercent,
  billDiscountAmount,
  onBillDiscountChange,
  totalCGST,
  totalSGST,
  totalIGST,
  roundOff,
  netPayable,
  itemCount,
  paymentMode,
  onPaymentModeChange,
  onSave,
  isSaving,
  disabled,
}) {
  const { t } = useTranslation();
  const [showPaymentOptions, setShowPaymentOptions] = useState(false);

  return (
    <div className="bg-white border-t border-neutral-border px-4 pt-3 flex flex-col gap-2.5" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 0.75rem)' }}>
      {/* Bill discount input */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-neutral-muted">Bill Discount %</span>
        <input
          type="number"
          inputMode="decimal"
          min={0}
          max={100}
          step="0.5"
          value={billDiscountPercent || ''}
          onChange={(e) => onBillDiscountChange(parseFloat(e.target.value) || 0)}
          placeholder="0"
          className="input-field text-sm text-right w-20 py-1"
        />
      </div>

      {/* Summary rows */}
      <div className="flex flex-col gap-0.5 text-xs">
        <div className="flex justify-between">
          <span className="text-neutral-muted">{t('pos.subtotal')}</span>
          <span>{formatCurrency(subtotal)}</span>
        </div>
        {totalDiscount > 0 && (
          <div className="flex justify-between text-success">
            <span>{t('pos.discount')}{billDiscountAmount > 0 ? ` (incl. ${billDiscountPercent}% bill)` : ''}</span>
            <span>-{formatCurrency(totalDiscount)}</span>
          </div>
        )}
        {totalCGST > 0 && (
          <div className="flex justify-between">
            <span className="text-neutral-muted">{t('pos.cgst')}</span>
            <span>{formatCurrency(totalCGST)}</span>
          </div>
        )}
        {totalSGST > 0 && (
          <div className="flex justify-between">
            <span className="text-neutral-muted">{t('pos.sgst')}</span>
            <span>{formatCurrency(totalSGST)}</span>
          </div>
        )}
        {totalIGST > 0 && (
          <div className="flex justify-between">
            <span className="text-neutral-muted">{t('pos.igst')}</span>
            <span>{formatCurrency(totalIGST)}</span>
          </div>
        )}
        {roundOff !== 0 && (
          <div className="flex justify-between">
            <span className="text-neutral-muted">{t('pos.roundOff')}</span>
            <span>{roundOff > 0 ? '+' : ''}{formatCurrency(roundOff)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-sm pt-1 border-t border-neutral-border/50">
          <span>{t('pos.netPayable')}</span>
          <span className="text-primary">{formatCurrency(netPayable)}</span>
        </div>
      </div>

      {/* Payment mode selector */}
      {showPaymentOptions ? (
        <div className="flex gap-2">
          {PAYMENT_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => { onPaymentModeChange(mode); setShowPaymentOptions(false); }}
              className={`flex-1 text-xs font-medium py-1.5 rounded-lg transition-colors ${
                paymentMode === mode
                  ? 'bg-primary text-white'
                  : 'bg-neutral-surface text-neutral-muted border border-neutral-border'
              }`}
            >
              {t(`pos.${mode}`)}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <span className="text-xs text-neutral-muted">{t('pos.paymentMode')}</span>
          <button
            type="button"
            onClick={() => setShowPaymentOptions(true)}
            className="text-xs font-medium text-primary"
          >
            {t(`pos.${paymentMode}`)} ›
          </button>
        </div>
      )}

      {/* Save button */}
      <button
        type="button"
        onClick={onSave}
        disabled={disabled || isSaving || itemCount === 0}
        className="btn-primary w-full text-sm font-semibold py-2.5 disabled:opacity-50"
      >
        {isSaving ? t('common.loading') : t('pos.saveAndPrint')}
      </button>
    </div>
  );
}
