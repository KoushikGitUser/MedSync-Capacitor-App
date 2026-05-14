import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import CurrencyInput from '@/components/common/CurrencyInput';
import MonthYearPicker from '@/components/common/MonthYearPicker';
import MedicineSearchInput from './MedicineSearchInput';
import { formatCurrency } from '@/utils/money';
import { safePackSize } from '@/utils/unit-conversion';

function parseScheme(str) {
  const match = str.trim().match(/^(\d+)\+(\d+)$/);
  if (!match) return null;
  return { x: parseInt(match[1]), y: parseInt(match[2]) };
}

export default function PurchaseLineItemRow({
  item,
  index,
  pharmacyState,
  supplierState,
  showScheme = false,
  onUpdate,
  onRemove,
}) {
  const { t } = useTranslation();
  const packSize = safePackSize(item);
  const isStrip = packSize > 1;
  const unitLabel = isStrip ? 'strips' : 'pcs';

  // Strip rate local state (₹/strip), two-way synced with item.purchaseRate
  const stripRateSrcRef = useRef('external');
  const [stripRate, setStripRate] = useState(
    item.purchaseRate > 0 ? Number(((item.purchaseRate * packSize) / 100).toFixed(2)) : ''
  );

  // Scheme notation local state e.g. "5+5", "10+2"
  const [scheme, setScheme] = useState('');

  // Sync stripRate when purchaseRate changes from an external source (e.g. CurrencyInput)
  useEffect(() => {
    if (stripRateSrcRef.current === 'stripInput') {
      stripRateSrcRef.current = 'external';
      return;
    }
    setStripRate(item.purchaseRate > 0 ? Number(((item.purchaseRate * packSize) / 100).toFixed(2)) : '');
  }, [item.purchaseRate, packSize]);

  const handleMedicineSelect = (med) => {
    onUpdate(index, {
      medicineId: med.medicineId,
      medicineName: med.medicineName,
      gstPercent: med.gstPercent,
      genericName: med.genericName || '',
      hsnCode: med.hsnCode || '',
      packSize: med.packSize || 10,
    });
  };

  const handleStripRateChange = (val) => {
    setStripRate(val);
    const parsed = parseFloat(val);
    stripRateSrcRef.current = 'stripInput';
    onUpdate(index, {
      purchaseRate: (val !== '' && !isNaN(parsed) && packSize) ? Math.round(parsed * 100 / packSize) : 0,
    });
  };

  const handleQtyChange = (val) => {
    const qty = parseInt(val) || 0;
    const updates = { qty };
    if (scheme) {
      const parsed = parseScheme(scheme);
      if (parsed && qty > 0) {
        updates.freeQty = Math.floor(qty / parsed.x) * parsed.y;
      }
    }
    onUpdate(index, updates);
  };

  const handleSchemeChange = (val) => {
    setScheme(val);
    const parsed = parseScheme(val);
    if (parsed && item.qty > 0) {
      onUpdate(index, { freeQty: Math.floor(item.qty / parsed.x) * parsed.y });
    }
  };

  // Computed scheme result for display
  let schemeResult = null;
  if (scheme && item.qty > 0) {
    const parsed = parseScheme(scheme);
    if (parsed) schemeResult = Math.floor(item.qty / parsed.x) * parsed.y;
  }

  // Compute gross line amount (qty × rate, before discount/GST — matches OCR review style)
  let lineGross = 0;
  if (item.medicineId && item.purchaseRate && item.qty) {
    const pieceQty = isStrip ? item.qty * packSize : item.qty;
    lineGross = item.purchaseRate * pieceQty; // paise, no discount/GST
  }

  return (
    <div className="card p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-neutral-muted">#{index + 1}</span>
        <button
          type="button"
          onClick={() => onRemove(index)}
          className="text-danger text-xs font-medium"
        >
          {t('purchases.removeLine')}
        </button>
      </div>

      {/* Medicine search */}
      <MedicineSearchInput
        value={item.medicineName}
        onSelect={handleMedicineSelect}
      />

      {/* Generic / molecule name subtitle */}
      {item.genericName && (
        <p className="text-xs text-neutral-muted italic -mt-1 px-0.5">{item.genericName}</p>
      )}

      {/* Row 1: Batch + Expiry + HSN */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">{t('medicines.batchNo')}</label>
          <input
            type="text"
            value={item.batchNo || ''}
            onChange={(e) => onUpdate(index, { batchNo: e.target.value })}
            className="input-field text-sm"
          />
        </div>
        <MonthYearPicker
          value={item.expiryDate || ''}
          onChange={(val) => onUpdate(index, { expiryDate: val })}
          label={t('medicines.expiryDate')}
        />
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">HSN</label>
          <input
            type="text"
            value={item.hsnCode || ''}
            onChange={(e) => onUpdate(index, { hsnCode: e.target.value })}
            className="input-field text-sm"
            placeholder="30049099"
          />
        </div>
      </div>

      {/* Row 2: Pack + Qty + Free */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">Pack</label>
          <input
            type="text"
            value={isStrip ? `1×${packSize}` : '1'}
            onChange={(e) => {
              const m = e.target.value.match(/(\d+)\s*[*xX×]\s*(\d+)/);
              if (m) onUpdate(index, { packSize: parseInt(m[1]) * parseInt(m[2]) });
              else {
                const n = parseInt(e.target.value);
                if (n > 0) onUpdate(index, { packSize: n });
              }
            }}
            className="input-field text-sm"
            placeholder="1×10"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">Qty ({unitLabel})</label>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={item.qty || ''}
            onChange={(e) => handleQtyChange(e.target.value)}
            className="input-field text-sm"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">Free</label>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={item.freeQty || ''}
            onChange={(e) => onUpdate(index, { freeQty: parseInt(e.target.value) || 0 })}
            className="input-field text-sm"
          />
        </div>
      </div>

      {/* Row 3: Rate + MRP + Disc% */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">Rate/Strip</label>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={stripRate}
            onChange={(e) => handleStripRateChange(e.target.value)}
            className="input-field text-sm"
            placeholder="0.00"
          />
        </div>
        <CurrencyInput
          value={item.mrp || 0}
          onChange={(paise) => onUpdate(index, { mrp: paise })}
          label={t('medicines.mrp')}
        />
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">Disc %</label>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="0.01"
            value={item.discountPercent || ''}
            onChange={(e) => onUpdate(index, { discountPercent: parseFloat(e.target.value) || 0 })}
            className="input-field text-sm"
          />
        </div>
      </div>

      {/* Row amount — gross only; discount & GST shown in footer */}
      <div className="flex items-center justify-between text-xs text-neutral-muted pt-1 border-t border-neutral-border/50">
        <span>{item.qty || 0} × {stripRate || 0} {isStrip ? '(strip)' : ''}{item.gstPercent > 0 ? ` · GST ${item.gstPercent}%` : ''}</span>
        <span className="font-semibold text-neutral-text">{formatCurrency(lineGross)}</span>
      </div>
    </div>
  );
}
