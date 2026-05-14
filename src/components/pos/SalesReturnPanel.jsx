import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';
import { SALES_RETURN_REASONS } from '@/constants/sales-options';
import salesService from '@/services/sales.service';

export default function SalesReturnPanel({ sale, items, onComplete, onCancel }) {
  const { t } = useTranslation();
  const [selectedItems, setSelectedItems] = useState(
    () => items.map((item) => ({ ...item, selected: false, returnQty: item.qty }))
  );
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleItem = (index) => {
    setSelectedItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const updateReturnQty = (index, qty) => {
    const parsed = parseInt(qty) || 0;
    setSelectedItems((prev) =>
      prev.map((item, i) =>
        i === index
          ? { ...item, returnQty: Math.min(Math.max(1, parsed), item.qty) }
          : item
      )
    );
  };

  const hasSelection = selectedItems.some((i) => i.selected && i.returnQty > 0);
  const isValid = hasSelection && reason;

  const handleSubmit = async () => {
    if (!isValid || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const returnLineItems = selectedItems
        .filter((i) => i.selected && i.returnQty > 0)
        .map((item) => ({
          medicine_id: item.medicine_id,
          batch_id: item.batch_id,
          medicine_name: item.medicine_name,
          batch_no: item.batch_no,
          expiry_date: item.expiry_date,
          hsn_code: item.hsn_code,
          schedule_type: item.schedule_type,
          return_qty: item.returnQty,
          mrp: item.mrp,
          selling_rate: item.selling_rate,
          discount_percent: item.discount_percent,
          discount_amount: item.discount_amount,
          gst_percent: item.gst_percent,
          cgst_amount: item.cgst_amount,
          sgst_amount: item.sgst_amount,
          igst_amount: item.igst_amount,
          total_amount: item.total_amount,
        }));

      const result = await salesService.createSalesReturn(sale.id, returnLineItems, reason);
      onComplete(result);
    } catch (err) {
      console.error('[SalesReturnPanel] Return error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex flex-col bg-white">
      {/* Header */}
      <div
        className="bg-white border-b border-neutral-border px-4 flex items-center justify-between"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.75rem)', paddingBottom: '0.75rem' }}
      >
        <h2 className="text-base font-semibold text-neutral-text">
          {t('pos.salesReturn')}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          className="text-neutral-muted hover:text-neutral-text p-1"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Items */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <p className="text-xs text-neutral-muted mb-3">{t('pos.selectItems')}</p>

        <div className="flex flex-col gap-2">
          {selectedItems.map((item, index) => (
            <div
              key={item.id}
              className={`card p-3 border-2 transition-colors ${
                item.selected ? 'border-primary' : 'border-transparent'
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={item.selected}
                  onChange={() => toggleItem(index)}
                  className="mt-1 w-4 h-4 rounded border-neutral-border text-primary focus:ring-primary"
                />
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-medium text-neutral-text block truncate">
                    {item.medicine_name}
                  </span>
                  <div className="flex items-center gap-3 text-xs text-neutral-muted mt-0.5">
                    <span>Batch: {item.batch_no}</span>
                    <span>Sold: {item.qty}</span>
                    <span>{formatCurrency(item.total_amount || 0)}</span>
                  </div>

                  {item.selected && (
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-xs text-neutral-muted">{t('pos.returnQty')}:</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={item.qty}
                        value={item.returnQty}
                        onChange={(e) => updateReturnQty(index, e.target.value)}
                        className="w-16 h-7 text-center text-sm border border-neutral-border rounded-lg"
                      />
                      <span className="text-xs text-neutral-muted">/ {item.qty}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Reason */}
        <div className="mt-4">
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('pos.returnReason')} <span className="text-danger">*</span>
          </label>
          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="input-field text-sm"
          >
            <option value="">{t('common.select')}</option>
            {SALES_RETURN_REASONS.map((r) => (
              <option key={r} value={r}>
                {t(`bills.reasons.${r}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Footer */}
      <div
        className="bg-white border-t border-neutral-border px-4 flex gap-2"
        style={{ paddingTop: '0.75rem', paddingBottom: 'calc(env(safe-area-inset-bottom) + 0.75rem)' }}
      >
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 text-sm font-medium py-2.5 rounded-lg border border-neutral-border text-neutral-text hover:bg-neutral-surface"
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!isValid || isSubmitting}
          className="flex-1 bg-danger text-white text-sm font-semibold py-2.5 rounded-lg disabled:opacity-50"
        >
          {isSubmitting ? t('common.loading') : t('pos.createReturn')}
        </button>
      </div>
    </div>
  );
}
