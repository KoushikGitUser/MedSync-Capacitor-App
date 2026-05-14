import { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useGeneratePo from '@/hooks/useGeneratePo';
import useToast from '@/hooks/useToast';
import usePharmacyStore from '@/stores/pharmacyStore';
import { formatCurrency } from '@/utils/money';
import { exportPDF } from '@/utils/pdf-export';
import { generateUUID } from '@/utils/uuid';
import SupplierSearchDropdown from '@/components/purchase/SupplierSearchDropdown';
import MedicineSearchInput from '@/components/purchase/MedicineSearchInput';
import LoadingSpinner from '@/components/common/LoadingSpinner';

// ─── Urgency helpers ─────────────────────────────────────────────────────────
function urgencyLabel(stock) {
  if (stock === 0) return { label: 'Out of stock', cls: 'bg-danger text-white' };
  if (stock <= 5)  return { label: `${stock} left`, cls: 'bg-danger/15 text-danger font-bold' };
  return               { label: `${stock} left`, cls: 'bg-warning/15 text-warning font-bold' };
}

const URGENCY_FILTERS = [
  { key: 'all',      label: 'All' },
  { key: 'zero',     label: 'Out of stock' },
  { key: 'critical', label: 'Critical (≤ 5)' },
  { key: 'low',      label: 'Low' },
];

// ─── Low-stock picker sheet ───────────────────────────────────────────────────
function LowStockPicker({ suggestions, isLoading, addedIds, onAdd, onRemove, onClose }) {
  const [search, setSearch]     = useState('');
  const [urgency, setUrgency]   = useState('all');
  const [mfr, setMfr]           = useState('');
  const searchRef               = useRef(null);

  useEffect(() => { searchRef.current?.focus(); }, []);

  const manufacturers = useMemo(() => {
    const set = new Set(suggestions.map((s) => s.manufacturer).filter(Boolean));
    return Array.from(set).sort();
  }, [suggestions]);

  const filtered = useMemo(() => {
    let list = suggestions;
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((s) =>
      s.name.toLowerCase().includes(q) || (s.manufacturer || '').toLowerCase().includes(q)
    );
    if (mfr) list = list.filter((s) => s.manufacturer === mfr);
    switch (urgency) {
      case 'zero':     list = list.filter((s) => s.currentStock === 0); break;
      case 'critical': list = list.filter((s) => s.currentStock > 0 && s.currentStock <= 5); break;
      case 'low':      list = list.filter((s) => s.currentStock > 5); break;
      default: break;
    }
    return list;
  }, [suggestions, search, urgency, mfr]);

  return (
    /* backdrop */
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      {/* sheet */}
      <div className="relative bg-white rounded-t-2xl flex flex-col max-h-[85vh]">
        {/* drag handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-neutral-border" />
        </div>

        {/* header */}
        <div className="flex items-center justify-between px-4 pb-3 border-b border-neutral-border">
          <div>
            <h2 className="text-sm font-semibold text-neutral-text">Low Stock Suggestions</h2>
            <p className="text-xs text-neutral-muted">{suggestions.length} medicines below minimum</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-neutral-muted">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* search */}
        <div className="px-4 pt-3 pb-2">
          <div className="relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
            </svg>
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or manufacturer..."
              className="w-full h-9 pl-9 pr-3 text-sm border border-neutral-border rounded-lg bg-neutral-surface focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>

        {/* urgency chips */}
        <div className="flex gap-1.5 px-4 pb-2 overflow-x-auto scrollbar-hide">
          {URGENCY_FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setUrgency(f.key)}
              className={`whitespace-nowrap px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                urgency === f.key
                  ? 'bg-primary text-white'
                  : 'bg-neutral-surface text-neutral-muted border border-neutral-border'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* manufacturer filter */}
        {manufacturers.length > 1 && (
          <div className="px-4 pb-2">
            <select
              value={mfr}
              onChange={(e) => setMfr(e.target.value)}
              className="w-full h-8 px-2 text-sm border border-neutral-border rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="">All manufacturers</option>
              {manufacturers.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        )}

        {/* results count */}
        <div className="px-4 pb-1">
          <p className="text-xs text-neutral-muted">
            {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
            {filtered.length !== suggestions.length && ` of ${suggestions.length}`}
          </p>
        </div>

        {/* list */}
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {isLoading ? (
            <LoadingSpinner />
          ) : filtered.length === 0 ? (
            <p className="text-sm text-neutral-muted text-center py-8">No items match your filters</p>
          ) : (
            <div className="flex flex-col gap-1.5">
              {filtered.map((item) => {
                const added = addedIds.has(item.medicineId);
                const u = urgencyLabel(item.currentStock);
                return (
                  <div
                    key={item.medicineId}
                    className={`flex items-center gap-3 p-2.5 rounded-lg border transition-colors ${
                      added ? 'border-primary/30 bg-primary/5' : 'border-neutral-border bg-white'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-neutral-text truncate">{item.name}</p>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        {item.manufacturer && (
                          <span className="text-[11px] text-neutral-muted truncate max-w-[140px]">{item.manufacturer}</span>
                        )}
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${u.cls}`}>{u.label}</span>
                        {item.lastPurchaseRate > 0 && (
                          <span className="text-[11px] text-neutral-muted">{formatCurrency(item.lastPurchaseRate)}/unit</span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => added ? onRemove(item.medicineId) : onAdd(item)}
                      className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                        added
                          ? 'bg-primary text-white'
                          : 'bg-neutral-surface border border-neutral-border text-neutral-muted hover:border-primary hover:text-primary'
                      }`}
                    >
                      {added ? (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      ) : (
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                        </svg>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* done */}
        <div className="px-4 py-3 border-t border-neutral-border">
          <button
            onClick={onClose}
            className="w-full bg-primary text-white text-sm font-semibold py-2.5 rounded-lg"
          >
            Done{addedIds.size > 0 ? ` · ${addedIds.size} selected` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Manual item row (committed vs searching) ─────────────────────────────────
function ManualItemRow({ item, onCommit, onQtyChange, onClear, onRemove, showToast }) {
  if (item.medicineId) {
    return (
      <div className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-primary/20 bg-primary/5">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-neutral-text truncate">{item.medicineName}</p>
          <button type="button" onClick={onClear} className="text-xs text-primary underline underline-offset-2 mt-0.5">
            Change
          </button>
        </div>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          value={item.orderQty}
          onChange={(e) => onQtyChange(Math.max(1, parseInt(e.target.value) || 1))}
          className="w-14 h-8 text-center text-sm border border-neutral-border rounded font-medium"
        />
        <button type="button" onClick={onRemove} className="shrink-0 text-neutral-muted hover:text-danger p-0.5">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-neutral-border">
      <div className="flex-1 min-w-0">
        <MedicineSearchInput
          value=""
          onSelect={(med) => {
            onCommit(med);
            showToast({ message: `${med.medicineName} added`, type: 'success' });
          }}
        />
        <p className="text-[11px] text-neutral-muted mt-1">Type medicine name to search</p>
      </div>
      <button type="button" onClick={onRemove} className="shrink-0 text-neutral-muted hover:text-danger p-0.5 mt-0.5">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default function GeneratePoPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();
  const pharmacy = usePharmacyStore((s) => s.pharmacy);

  const fromPurchases = location.pathname.startsWith('/purchases');
  const returnTo = fromPurchases ? '/purchases' : '/inventory';

  const [createdPo, setCreatedPo]   = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [isPdfLoading, setIsPdfLoading] = useState(false);

  // Items the user has chosen to order (from picker or manual)
  const [orderItems, setOrderItems] = useState([]);

  const {
    suggestions,
    isLoadingSuggestions,
    supplierId,
    supplierName,
    notes,
    isSaving,
    selectSupplier,
    setNotes,
    createPo,
  } = useGeneratePo();

  // IDs already in the order (for picker toggle state)
  const addedMedicineIds = useMemo(
    () => new Set(orderItems.map((i) => i.medicineId).filter(Boolean)),
    [orderItems]
  );

  const estimatedTotal = useMemo(
    () => orderItems.reduce((sum, i) => sum + (i.orderQty || 0) * (i.lastPurchaseRate || 0), 0),
    [orderItems]
  );

  // ── Picker: add/remove low-stock suggestion ──
  const addFromPicker = (suggestion) => {
    setOrderItems((prev) => [
      ...prev,
      {
        tempId: generateUUID(),
        medicineId: suggestion.medicineId,
        medicineName: suggestion.name,
        manufacturer: suggestion.manufacturer,
        currentStock: suggestion.currentStock,
        orderQty: suggestion.suggestedQty,
        lastPurchaseRate: suggestion.lastPurchaseRate,
        isManual: false,
      },
    ]);
  };

  const removeFromOrder = (medicineId) => {
    setOrderItems((prev) => prev.filter((i) => i.medicineId !== medicineId));
  };

  // ── Manual items ──
  const [manualItems, setManualItems] = useState([]);

  const addManualRow = () => {
    setManualItems((prev) => [...prev, { tempId: generateUUID(), medicineId: null, medicineName: '', orderQty: 1 }]);
  };

  const commitManual = (tempId, med) => {
    setManualItems((prev) =>
      prev.map((i) => i.tempId === tempId ? { ...i, medicineId: med.medicineId, medicineName: med.medicineName } : i)
    );
  };

  const clearManual = (tempId) => {
    setManualItems((prev) =>
      prev.map((i) => i.tempId === tempId ? { ...i, medicineId: null, medicineName: '' } : i)
    );
  };

  const updateManualQty = (tempId, qty) => {
    setManualItems((prev) => prev.map((i) => i.tempId === tempId ? { ...i, orderQty: qty } : i));
  };

  const removeManual = (tempId) => {
    setManualItems((prev) => prev.filter((i) => i.tempId !== tempId));
  };

  // ── Save ──
  const handleCreate = async () => {
    if (!supplierId) {
      showToast({ message: 'Please select a supplier first', type: 'error' });
      return;
    }
    const committedManual = manualItems.filter((i) => i.medicineId && i.orderQty > 0);
    const allItems = [
      ...orderItems.map((i) => ({
        medicineId: i.medicineId,
        name: i.micineName || i.medicineName,
        manufacturer: i.manufacturer || '',
        currentStock: i.currentStock || 0,
        orderQty: i.orderQty,
        lastPurchaseRate: i.lastPurchaseRate || 0,
      })),
      ...committedManual.map((i) => ({
        medicineId: i.medicineId,
        name: i.medicineName,
        manufacturer: '',
        currentStock: 0,
        orderQty: i.orderQty,
        lastPurchaseRate: 0,
      })),
    ];
    if (!allItems.length) {
      showToast({ message: 'Add at least one item', type: 'error' });
      return;
    }
    try {
      const result = await createPo(allItems);
      if (result) {
        setCreatedPo({ poId: result.poId, poNumber: result.poNumber, items: allItems, supplierName, estimatedTotal, notes });
        showToast({ message: t('inventory.poCreatedMsg', { poNumber: result.poNumber }), type: 'success' });
      }
    } catch {
      showToast({ message: t('inventory.poError'), type: 'error' });
    }
  };

  // ── PDF ──
  const handleDownloadPdf = async () => {
    if (!createdPo) return;
    setIsPdfLoading(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const columns = [
        { key: 'name',            labelKey: 'Medicine',      type: 'text' },
        { key: 'manufacturer',    labelKey: 'Manufacturer',  type: 'text' },
        { key: 'currentStock',    labelKey: 'Current Stock', type: 'number' },
        { key: 'orderQty',        labelKey: 'Order Qty',     type: 'number' },
        { key: 'lastPurchaseRate',labelKey: 'Rate (₹)',      type: 'currency' },
        { key: 'amount',          labelKey: 'Amount (₹)',    type: 'currency' },
      ];
      const rows = createdPo.items.map((i) => ({ ...i, amount: i.orderQty * (i.lastPurchaseRate || 0) }));
      rows.push({ name: 'TOTAL', manufacturer: '', currentStock: '', orderQty: rows.reduce((s, r) => s + r.orderQty, 0), lastPurchaseRate: '', amount: createdPo.estimatedTotal });
      await exportPDF(`PO-${createdPo.poNumber}-${today}`, columns, rows, {
        title: `Purchase Order — ${createdPo.poNumber}`, pharmacy, t,
        dateFrom: `Supplier: ${createdPo.supplierName || 'N/A'}`,
        dateTo: `Date: ${today}`,
      });
    } catch {
      showToast({ message: 'PDF export failed', type: 'error' });
    } finally {
      setIsPdfLoading(false);
    }
  };

  const totalItemCount = orderItems.length + manualItems.filter((i) => i.medicineId).length;
  const canSave = !!supplierId && totalItemCount > 0;

  // ── Success screen ──
  if (createdPo) {
    return (
      <div className="p-4 pb-8 flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-full bg-success/10 flex items-center justify-center mb-4 mt-8">
          <svg className="w-8 h-8 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-neutral-text mb-1">
          {t('inventory.poCreatedMsg', { poNumber: createdPo.poNumber })}
        </h2>
        <p className="text-sm text-neutral-muted mb-2">
          {t('inventory.supplier')}: <span className="font-medium">{createdPo.supplierName}</span>
        </p>
        <p className="text-sm text-neutral-muted mb-6">
          {createdPo.items.length} items · {formatCurrency(createdPo.estimatedTotal)} estimated
        </p>
        <button onClick={() => navigate(`/purchases/orders/${createdPo.poId}`)}
          className="w-full max-w-xs bg-primary text-white text-sm font-semibold py-3 rounded-lg mb-3 flex items-center justify-center gap-2">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
          View Order
        </button>
        <button onClick={handleDownloadPdf} disabled={isPdfLoading}
          className="w-full max-w-xs text-sm font-semibold py-3 rounded-lg mb-3 border border-neutral-border text-neutral-text flex items-center justify-center gap-2 disabled:opacity-60">
          {isPdfLoading
            ? <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
            : <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
          }
          {isPdfLoading ? 'Generating PDF...' : 'Download PO as PDF'}
        </button>
        <button onClick={() => navigate(returnTo)}
          className="w-full max-w-xs text-sm font-medium py-3 rounded-lg text-neutral-muted">
          {t('common.back')} to {fromPurchases ? 'Purchases' : 'Inventory'}
        </button>
      </div>
    );
  }

  // ── Main form ──
  return (
    <div className="p-4 pb-8">
      <button onClick={() => navigate(returnTo)}
        className="flex items-center gap-1 text-sm text-primary font-medium mb-3">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        {t('common.back')}
      </button>

      <h1 className="text-base font-semibold text-neutral-text mb-0.5">
        {fromPurchases ? t('purchases.newOrder') : t('inventory.generatePO')}
      </h1>
      <p className="text-xs text-neutral-muted mb-4">
        Select supplier, pick medicines, save order.
      </p>

      {/* Supplier */}
      <div className="mb-4">
        <SupplierSearchDropdown
          value={supplierName}
          onSelect={(id, name) => selectSupplier(id, name)}
          returnTo={fromPurchases ? '/purchases/orders/new' : '/purchases/orders/new'}
        />
      </div>

      {/* Order items */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-semibold text-neutral-text uppercase tracking-wide">
            Order items {totalItemCount > 0 && `(${totalItemCount})`}
          </p>
          {estimatedTotal > 0 && (
            <span className="text-xs font-semibold text-primary">{formatCurrency(estimatedTotal)} est.</span>
          )}
        </div>

        {orderItems.length === 0 && manualItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-neutral-border p-6 text-center">
            <p className="text-sm text-neutral-muted">No items added yet.</p>
            <p className="text-xs text-neutral-muted mt-1">Use the buttons below to add medicines.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 mb-2">
            {/* Items from picker */}
            {orderItems.map((item) => {
              const u = urgencyLabel(item.currentStock ?? -1);
              return (
                <div key={item.tempId} className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-neutral-border bg-white">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-neutral-text truncate">{item.medicineName}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {item.manufacturer && (
                        <span className="text-[11px] text-neutral-muted truncate max-w-[120px]">{item.manufacturer}</span>
                      )}
                      {item.currentStock !== undefined && item.currentStock >= 0 && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${u.cls}`}>{u.label}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs text-neutral-muted">Qty</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={item.orderQty}
                      onChange={(e) => setOrderItems((prev) =>
                        prev.map((i) => i.tempId === item.tempId ? { ...i, orderQty: Math.max(1, parseInt(e.target.value) || 1) } : i)
                      )}
                      className="w-14 h-8 text-center text-sm border border-neutral-border rounded"
                    />
                  </div>
                  <button onClick={() => removeFromOrder(item.medicineId)}
                    className="shrink-0 text-neutral-muted hover:text-danger p-0.5">
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              );
            })}

            {/* Manual items */}
            {manualItems.map((item) => (
              <ManualItemRow
                key={item.tempId}
                item={item}
                onCommit={(med) => commitManual(item.tempId, med)}
                onQtyChange={(qty) => updateManualQty(item.tempId, qty)}
                onClear={() => clearManual(item.tempId)}
                onRemove={() => removeManual(item.tempId)}
                showToast={showToast}
              />
            ))}
          </div>
        )}
      </div>

      {/* Add buttons */}
      <div className="flex gap-2 mb-4">
        <button
          type="button"
          onClick={() => setShowPicker(true)}
          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-primary text-primary text-sm font-medium hover:bg-primary/5 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zM3.75 12h.007v.008H3.75V12zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm-.375 5.25h.007v.008H3.75v-.008zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
          </svg>
          Add from low stock
          {!isLoadingSuggestions && suggestions.length > 0 && (
            <span className="bg-danger text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-0.5">
              {suggestions.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={addManualRow}
          className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-neutral-border text-neutral-muted text-sm font-medium hover:border-primary hover:text-primary transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Add manually
        </button>
      </div>

      {/* Notes */}
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
        className="input-field text-sm resize-none mb-3"
        placeholder="Notes or expected delivery date (optional)"
      />

      {/* Save */}
      <button
        onClick={handleCreate}
        disabled={!canSave || isSaving}
        className="w-full bg-primary text-white text-sm font-semibold py-3 rounded-lg disabled:opacity-40"
      >
        {isSaving
          ? t('common.loading')
          : canSave
            ? `Save Order (${totalItemCount} item${totalItemCount !== 1 ? 's' : ''})`
            : !supplierId ? 'Select a supplier to continue' : 'Add at least one item'}
      </button>

      {/* Picker sheet */}
      {showPicker && (
        <LowStockPicker
          suggestions={suggestions}
          isLoading={isLoadingSuggestions}
          addedIds={addedMedicineIds}
          onAdd={addFromPicker}
          onRemove={removeFromOrder}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}
