import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import medicineService from '@/services/medicine.service';

/**
 * A single editable row in the OCR review step.
 *
 * Props:
 *   item    - { rawName, matchedMedicine, batchNo, expiryDate, qty, rate, mrp }
 *   index   - row index (for display)
 *   onUpdate(index, field, value) - callback to update a field
 *   onRemove(index) - callback to remove the row
 */
export default function OcrLineItemCard({ item, index, onUpdate, onRemove }) {
  const { t } = useTranslation();
  const isUnmatched = !item.matchedMedicine;

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [showSearch, setShowSearch] = useState(false);
  const debounceRef = useRef(null);

  // Live search as user types
  useEffect(() => {
    if (!searchQuery || searchQuery.length < 2) {
      setSearchResults([]);
      return;
    }
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const { medicines } = await medicineService.searchMedicines(searchQuery, { page: 1, pageSize: 8 });
        setSearchResults(medicines || []);
      } catch {
        setSearchResults([]);
      }
    }, 250);
    return () => clearTimeout(debounceRef.current);
  }, [searchQuery]);

  const handleSelectMedicine = (med) => {
    onUpdate(index, 'matchedMedicine', med);
    setShowSearch(false);
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleUnlink = () => {
    onUpdate(index, 'matchedMedicine', null);
  };

  const isFlagged = item._flagged || item._corrected;

  return (
    <div className={`card p-3 ${isUnmatched ? 'border border-warning/60' : ''} ${isFlagged ? 'border-l-4 border-l-warning bg-warning/5' : ''}`}>
      {/* Verify nudge — shown on every item (corrected or flagged) */}
      {(item._corrected || item._flagged) && (
        <p className="text-[9px] font-semibold text-warning mb-1 flex items-center gap-0.5">
          <svg className="w-3 h-3 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126z" />
          </svg>
          Please verify — may have incorrect values
        </p>
      )}
      {/* Medicine name row */}
      <div className="flex items-start justify-between mb-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] text-neutral-muted mb-0.5">
            {t('purchases.ocrRawName')}: <span className="italic">{item.rawName}</span>
          </p>
          {item.matchedMedicine ? (
            <div className="flex items-center gap-1.5">
              <p className="text-base font-bold text-neutral-text truncate">
                {item.matchedMedicine.name}
              </p>
              <button
                onClick={handleUnlink}
                className="text-[10px] text-neutral-muted underline flex-shrink-0"
              >
                change
              </button>
            </div>
          ) : (
            <>
              <p className="text-xs font-medium text-warning flex items-center gap-1">
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
                {t('purchases.ocrUnmatched')}
              </p>
              {!showSearch && (
                <button
                  onClick={() => { setShowSearch(true); setSearchQuery(item.rawName || ''); }}
                  className="mt-1 text-[11px] text-primary font-medium"
                >
                  Search &amp; link medicine
                </button>
              )}
            </>
          )}
        </div>
        <button
          onClick={() => onRemove(index)}
          className="ml-2 text-xs text-danger font-medium flex-shrink-0 p-1"
        >
          {t('purchases.ocrDeleteRow')}
        </button>
      </div>

      {/* Medicine search dropdown */}
      {showSearch && isUnmatched && (
        <div className="mb-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type medicine name..."
            className="input-field text-xs py-1.5 mb-1"
            autoFocus
          />
          {searchResults.length > 0 && (
            <div className="border border-neutral-border rounded-lg max-h-36 overflow-y-auto bg-white">
              {searchResults.map((med) => (
                <button
                  key={med.id}
                  onClick={() => handleSelectMedicine(med)}
                  className="w-full text-left px-2.5 py-2 text-xs border-b border-neutral-border/50 last:border-0 hover:bg-primary/5 active:bg-primary/10"
                >
                  <span className="font-medium text-neutral-text">{med.name}</span>
                  {med.manufacturer && (
                    <span className="text-neutral-muted ml-1">— {med.manufacturer}</span>
                  )}
                </button>
              ))}
            </div>
          )}
          {searchQuery.length >= 2 && searchResults.length === 0 && (
            <p className="text-[10px] text-neutral-muted px-1">No medicines found</p>
          )}
          <button
            onClick={() => { setShowSearch(false); setSearchQuery(''); }}
            className="mt-1 text-[10px] text-neutral-muted"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Editable fields */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">{t('medicines.batchNo')}</label>
          <input
            type="text"
            value={item.batchNo}
            onChange={(e) => onUpdate(index, 'batchNo', e.target.value)}
            className="input-field text-xs py-1.5"
            placeholder="Batch No."
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">{t('medicines.expiryDate')}</label>
          <input
            type="month"
            value={item.expiryDate}
            onChange={(e) => onUpdate(index, 'expiryDate', e.target.value)}
            className="input-field text-xs py-1.5"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">HSN</label>
          <input
            type="text"
            value={item.hsnCode || ''}
            onChange={(e) => onUpdate(index, 'hsnCode', e.target.value)}
            className="input-field text-xs py-1.5"
            placeholder="30049099"
          />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 mt-2">
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">Pack</label>
          <input
            type="text"
            value={item.pack || ''}
            onChange={(e) => onUpdate(index, 'pack', e.target.value)}
            className="input-field text-xs py-1.5"
            placeholder="10*15"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">{t('purchases.ocrQty')}</label>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={item.qty}
            onChange={(e) => onUpdate(index, 'qty', parseInt(e.target.value) || 0)}
            className="input-field text-xs py-1.5"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">Free</label>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={item.freeQty || ''}
            onChange={(e) => onUpdate(index, 'freeQty', parseInt(e.target.value) || 0)}
            className="input-field text-xs py-1.5"
            placeholder="0"
          />
        </div>
      </div>
      <div className="grid grid-cols-4 gap-2 mt-2">
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">{t('medicines.purchaseRate')}</label>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={item.rate}
            onChange={(e) => onUpdate(index, 'rate', parseFloat(e.target.value) || 0)}
            className="input-field text-xs py-1.5"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">{t('medicines.mrp')}</label>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={item.mrp}
            onChange={(e) => onUpdate(index, 'mrp', parseFloat(e.target.value) || 0)}
            className="input-field text-xs py-1.5"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">GST %</label>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="0.5"
            value={item.gstPercent ?? ''}
            onChange={(e) => onUpdate(index, 'gstPercent', parseFloat(e.target.value) || 0)}
            className="input-field text-xs py-1.5"
            placeholder="12"
          />
        </div>
        <div>
          <label className="block text-[10px] text-neutral-muted mb-0.5">Disc %</label>
          <input
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step="0.01"
            value={item.discountPercent || ''}
            onChange={(e) => onUpdate(index, 'discountPercent', parseFloat(e.target.value) || 0)}
            className="input-field text-xs py-1.5"
            placeholder="0"
          />
        </div>
      </div>

      {/* Line amount — qty × rate only; discount & GST shown at bottom */}
      {item.qty > 0 && item.rate > 0 && (
        <div className="mt-2 pt-2 border-t border-neutral-border/50 flex justify-between items-center">
          <span className="text-[10px] text-neutral-muted">
            {item.qty} × {item.rate.toFixed(2)}
          </span>
          <span className="text-xs font-semibold text-neutral-text">
            ₹{(item.qty * item.rate).toFixed(2)}
          </span>
        </div>
      )}
    </div>
  );
}
