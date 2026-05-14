import { useTranslation } from 'react-i18next';
import CurrencyInput from '@/components/common/CurrencyInput';
import { calculateLineItem } from '@/utils/gst-calculator';
import { formatCurrency } from '@/utils/money';
import { safePackSize } from '@/utils/unit-conversion';

export default function WholesaleLineItemRow({
  item,
  index,
  pharmacyState,
  partyState,
  onUpdate,
  onRemove,
}) {
  const { t } = useTranslation();
  const packSize = safePackSize(item);
  const unitLabel = packSize > 1 ? 'strips' : 'pcs';

  // Compute line total (qty in pieces for correct amounts)
  let lineTotal = 0;
  let lineTax = 0;
  if (item.medicineId && item.sellingRate && item.qty) {
    const pieceQty = packSize > 1 ? item.qty * packSize : item.qty;
    const calc = calculateLineItem(
      item.sellingRate,
      pieceQty,
      item.tradeDiscount || 0,
      item.gstPercent || 0,
      pharmacyState,
      partyState
    );
    lineTotal = calc.totalAmount;
    lineTax = calc.totalTax;
  }

  return (
    <div className="card p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-semibold text-neutral-text">{item.medicineName || '—'}</span>
          <span className="text-[10px] text-neutral-muted ml-2">#{index + 1}</span>
        </div>
        <button
          type="button"
          onClick={() => onRemove(index)}
          className="text-danger text-xs font-medium"
        >
          {t('wholesale.removeLine')}
        </button>
      </div>

      {/* Batch info (read-only since auto-selected by FIFO) */}
      <div className="grid grid-cols-2 gap-2 text-[11px] text-neutral-muted">
        <div>
          <span className="font-medium">{t('medicines.batchNo')}:</span> {item.batchNo}
        </div>
        <div>
          <span className="font-medium">Exp:</span> {item.expiryDate || '—'}
        </div>
      </div>

      {/* Qty + Free Qty + Trade Discount */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">Qty ({unitLabel})</label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={item.maxQty || undefined}
            value={item.qty || ''}
            onChange={(e) => onUpdate(index, { qty: parseInt(e.target.value) || 1 })}
            className="input-field text-sm"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">{t('wholesale.freeQty')}</label>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={item.freeQty || ''}
            onChange={(e) => onUpdate(index, { freeQty: parseInt(e.target.value) || 0 })}
            className="input-field text-sm"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">{t('wholesale.tradeDiscount')}</label>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="0.01"
            value={item.tradeDiscount || ''}
            onChange={(e) => onUpdate(index, { tradeDiscount: parseFloat(e.target.value) || 0 })}
            className="input-field text-sm"
          />
        </div>
      </div>

      {/* Selling Rate + MRP */}
      <div className="grid grid-cols-2 gap-2">
        <CurrencyInput
          value={item.sellingRate || 0}
          onChange={(paise) => onUpdate(index, { sellingRate: paise })}
          label="Selling Rate (PTR)"
        />
        <CurrencyInput
          value={item.mrp || 0}
          onChange={(paise) => onUpdate(index, { mrp: paise })}
          label={t('medicines.mrp')}
        />
      </div>

      {/* GST + Total */}
      <div className="flex items-center justify-between text-xs text-neutral-muted pt-1 border-t border-neutral-border/50">
        <span>GST {item.gstPercent || 0}%: {formatCurrency(lineTax)}</span>
        <span className="font-semibold text-neutral-text">{formatCurrency(lineTotal)}</span>
      </div>
    </div>
  );
}
