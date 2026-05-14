import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { formatCurrency } from '@/utils/money';
import { formatExpiry, daysUntilExpiry } from '@/utils/date';
import { calculateLineItem } from '@/utils/gst-calculator';
import salesService from '@/services/sales.service';

export default function PosLineItem({
  item,
  pharmacyState,
  onUpdateQty,
  onUpdateDiscount,
  onUpdateBatch,
  onRemove,
  canApplyDiscount,
}) {
  const { t } = useTranslation();
  const [batches, setBatches] = useState([]);

  useEffect(() => {
    salesService.getAvailableBatches(item.medicineId).then(setBatches).catch(() => {});
  }, [item.medicineId]);

  const calc = calculateLineItem(
    item.sellingRate,
    item.qty,
    item.discountPercent || 0,
    item.gstPercent || 0,
    pharmacyState,
    null
  );

  const days = daysUntilExpiry(item.expiryDate);
  const isExpiringSoon = days > 0 && days <= 90;

  const handleBatchChange = (batchId) => {
    const b = batches.find((x) => x.id === batchId);
    if (!b) return;
    const gstFactor = 1 + (b.gst_percent || 0) / 100;
    const mrpCap = b.mrp > 0 ? Math.round(b.mrp / gstFactor) : 0;
    const rate = b.selling_rate > 0
      ? b.selling_rate
      : (b.mrp > 0 ? Math.round(b.mrp / gstFactor) : 0);
    onUpdateBatch(item.lineId, {
      batchId: b.id,
      batchNo: b.batch_no,
      expiryDate: b.expiry_date,
      mrp: b.mrp,
      sellingRate: mrpCap > 0 ? Math.min(rate, mrpCap) : rate,
      gstPercent: b.gst_percent ?? item.gstPercent,
      maxQty: b.stock_qty,
    });
  };

  return (
    <div className="card p-2.5 flex flex-col gap-1.5">
      {/* Row 1: Name + Remove */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-medium text-neutral-text truncate">
              {item.medicineName}
            </span>
            {item.scheduleType && item.scheduleType !== 'NONE' && (
              <span className="text-[9px] font-bold text-white bg-danger px-1 rounded flex-shrink-0">
                {item.scheduleType}
              </span>
            )}
          </div>

          {/* Batch selector */}
          {batches.length > 1 ? (
            <select
              value={item.batchId}
              onChange={(e) => handleBatchChange(e.target.value)}
              className="mt-0.5 text-[11px] text-neutral-text border border-neutral-border rounded-md px-1.5 py-0.5 bg-white w-full max-w-xs"
            >
              {batches.map((b) => {
                const d = daysUntilExpiry(b.expiry_date);
                const expLabel = formatExpiry(b.expiry_date);
                const warning = d > 0 && d <= 90 ? ' ⚠' : '';
                return (
                  <option key={b.id} value={b.id}>
                    {b.batch_no} · Exp: {expLabel} · Qty: {b.stock_qty}{warning}
                  </option>
                );
              })}
            </select>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-neutral-muted">
              <span>{t('pos.batchNo')}: {item.batchNo}</span>
              <span className={isExpiringSoon ? 'text-warning font-medium' : ''}>
                {t('pos.expiryShort')}: {formatExpiry(item.expiryDate)}
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => onRemove(item.lineId)}
          className="text-neutral-muted hover:text-danger p-2 flex-shrink-0 min-h-touch min-w-touch flex items-center justify-center"
          aria-label="Remove item"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Row 2: Qty stepper + Discount + Total */}
      <div className="flex items-center justify-between gap-2">
        {/* Qty stepper */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onUpdateQty(item.lineId, item.qty - 1)}
            disabled={item.qty <= 1}
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-neutral-surface text-neutral-text text-sm font-bold disabled:opacity-30"
            aria-label="Decrease quantity"
          >
            −
          </button>
          <input
            type="number"
            inputMode="numeric"
            value={item.qty}
            onChange={(e) => onUpdateQty(item.lineId, parseInt(e.target.value) || 1)}
            className="w-10 h-10 text-center text-sm font-medium border border-neutral-border rounded-lg"
            aria-label="Quantity"
          />
          <button
            type="button"
            onClick={() => onUpdateQty(item.lineId, item.qty + 1)}
            disabled={item.qty >= item.maxQty}
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-neutral-surface text-neutral-text text-sm font-bold disabled:opacity-30"
            aria-label="Increase quantity"
          >
            +
          </button>
        </div>

        {/* Discount (only if permitted) */}
        {canApplyDiscount && (
          <div className="flex items-center gap-1">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step={0.5}
              value={item.discountPercent || ''}
              onChange={(e) => onUpdateDiscount(item.lineId, parseFloat(e.target.value) || 0)}
              placeholder="0"
              className="w-12 h-7 text-center text-xs border border-neutral-border rounded-lg"
            />
            <span className="text-[10px] text-neutral-muted">%</span>
          </div>
        )}

        {/* Line total (taxable amount ex-GST, matches Subtotal row) */}
        <span className="text-sm font-semibold text-neutral-text whitespace-nowrap">
          {formatCurrency(calc.gross)}
        </span>
      </div>
    </div>
  );
}
