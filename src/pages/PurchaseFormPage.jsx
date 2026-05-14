import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import usePurchaseForm from '@/hooks/usePurchaseForm';
import usePharmacyStore from '@/stores/pharmacyStore';
import usePurchaseStore from '@/stores/purchaseStore';
import inventoryService from '@/services/inventory.service';
import supplierService from '@/services/supplier.service';
import SupplierSearchDropdown from '@/components/purchase/SupplierSearchDropdown';
import PurchaseLineItemRow from '@/components/purchase/PurchaseLineItemRow';
import PurchaseSummaryFooter from '@/components/purchase/PurchaseSummaryFooter';
import BackButton from '@/components/common/BackButton';

// Generates a suggested batch number for PO pre-fills (e.g. B-20250305-01).
// Always editable — pharmacist should replace with actual number from the strip.
function genBatchNo(index) {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `B-${yyyy}${mm}${dd}-${String(index + 1).padStart(2, '0')}`;
}

// Generates a placeholder invoice number (e.g. GRN-20250305-1430).
// Always editable — pharmacist should replace with actual invoice number from distributor.
function genInvoiceNo() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `GRN-${yyyy}${mm}${dd}-${hh}${min}`;
}

const EMPTY_LINE = {
  medicineId: null,
  medicineName: '',
  genericName: '',
  hsnCode: '',
  packSize: 10,
  qtyUnit: 'strip',
  batchNo: '',
  expiryDate: '',
  mfgDate: '',
  qty: 0,
  freeQty: 0,
  mrp: 0,
  purchaseRate: 0,
  discountPercent: 0,
  gstPercent: 12,
};

export default function PurchaseFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { showToast, clearAllToasts } = useToast();
  const ocrAppliedRef = useRef(false);
  const poAppliedRef = useRef(false);
  const [ocrSuggestName, setOcrSuggestName] = useState(null); // OCR name when no supplier match found
  const [isLoadingEdit, setIsLoadingEdit] = useState(false);
  const entityType = usePharmacyStore((s) => s.pharmacy?.entity_type);
  const pharmacyState = usePharmacyStore((s) => s.pharmacy?.state || '');
  const showScheme = entityType === 'wholesaler' || entityType === 'both';

  const {
    supplierId,
    supplierName,
    supplierState,
    invoiceNo,
    invoiceDate,
    lineItems,
    paymentAmount,
    paymentMode,
    notes,
    isSaving,
    subtotal,
    totalDiscount,
    taxableTotal,
    totalCGST,
    totalSGST,
    totalIGST,
    gstBreakdown,
    grandTotal,
    paymentStatus,
    billDiscountType,
    billDiscountValue,
    billDiscountAmount,
    setBillDiscount,
    isOpeningStock,
    setIsOpeningStock,
    linkedPoId,
    linkedPoNumber,
    setSupplier,
    setLinkedPo,
    setInvoiceNo,
    setInvoiceDate,
    addLineItem,
    updateLineItem,
    removeLineItem,
    setPaymentAmount,
    setPaymentMode,
    setNotes,
    resetForm,
    loadPurchaseForEdit,
    savePurchase,
  } = usePurchaseForm();

  // State for open orders dropdown
  const [pendingOrders, setPendingOrders] = useState([]);
  const [ordersDropdownOpen, setOrdersDropdownOpen] = useState(false);

  // Load existing purchase data when editing
  useEffect(() => {
    if (id) {
      setIsLoadingEdit(true);
      loadPurchaseForEdit(id)
        .catch((err) => {
          console.error('[PurchaseFormPage] Load edit failed:', err);
          showToast({ message: 'Failed to load purchase data', type: 'error' });
        })
        .finally(() => setIsLoadingEdit(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Reset form on mount for new purchase; consume OCR data or poId if present
  useEffect(() => {
    if (!id) {
      // If store already has line items, user is returning from a sub-page
      // (e.g. creating a new supplier). Don't reset — just pick up any passed supplier.
      // Exception: fresh OCR data always replaces the current form.
      const hasActiveForm = usePurchaseStore.getState().lineItems.length > 0;
      const incomingOcr = location.state?.fromOcr && location.state?.ocrData;

      if (hasActiveForm && !incomingOcr) {
        // Auto-select a supplier that was just created and passed back via location state
        if (location.state?.createdSupplier) {
          const s = location.state.createdSupplier;
          setSupplier(s.id, s.name, s.state || '');
          setOcrSuggestName(null);
          navigate(location.pathname, { replace: true, state: null });
        }
        return;
      }

      resetForm();

      // Opening stock mode: pre-fill supplier, OS- invoice prefix, mark as opening stock
      if (location.state?.openingStock && location.state?.createdSupplier) {
        const s = location.state.createdSupplier;
        setSupplier(s.id, s.name, s.state || '');
        const d = new Date();
        const dateStr = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
        setInvoiceNo(`OS-${dateStr}`);
        setIsOpeningStock(true);
        navigate(location.pathname, { replace: true, state: null });
        return;
      }

      setInvoiceNo(genInvoiceNo());

      // OCR data
      const ocrState = location.state;
      if (ocrState?.fromOcr && ocrState?.ocrData && !ocrAppliedRef.current) {
        ocrAppliedRef.current = true;
        const { supplierName: ocrSupplier, invoiceNo: ocrInvoice, invoiceDate: ocrDate, items } = ocrState.ocrData;

        if (ocrInvoice) setInvoiceNo(ocrInvoice);
        if (ocrDate) setInvoiceDate(ocrDate);

        if (ocrSupplier) {
          // Fuzzy-match against existing suppliers
          (async () => {
            try {
              const allSuppliers = await supplierService.getAllActiveSuppliers();
              const q = ocrSupplier.toLowerCase();
              const matched = allSuppliers.find((s) => {
                const sn = s.name.toLowerCase();
                return sn.includes(q.slice(0, 6)) || q.includes(sn.slice(0, 6));
              });
              if (matched) {
                // Auto-select the matched supplier
                setSupplier(matched.id, matched.name, matched.state || '');
              } else {
                // No match — open dropdown with OCR name so user can pick or create
                setOcrSuggestName(ocrSupplier);
              }
            } catch {
              setOcrSuggestName(ocrSupplier);
            }
          })();
        }

        for (const item of (items || [])) {
          addLineItem({
            ...EMPTY_LINE,
            medicineId: item.medicineId,
            medicineName: item.medicineName,
            hsnCode: item.hsnCode || '',
            packSize: item.packSize || EMPTY_LINE.packSize,
            gstPercent: item.gstPercent || 0,
            batchNo: item.batchNo || '',
            expiryDate: item.expiryDate || '',
            qty: item.qty || 1,
            freeQty: item.freeQty || 0,
            purchaseRate: item.purchaseRate || 0,
            sellingRate: item.sellingRate || 0,
            mrp: item.mrp || 0,
            discountPercent: item.discountPercent || 0,
          });
        }

        // Clear state so back-navigation doesn't re-apply
        navigate(location.pathname, { replace: true, state: null });
        return;
      }

      // Pre-fill from PO (query param ?poId=xxx)
      const poId = searchParams.get('poId');
      if (poId && !poAppliedRef.current) {
        poAppliedRef.current = true;
        (async () => {
          try {
            const [po, poItems] = await Promise.all([
              inventoryService.getPurchaseOrderById(poId),
              inventoryService.getPurchaseOrderItems(poId),
            ]);
            if (po) {
              setLinkedPo(po.id, po.po_number);
              if (po.supplier_id) {
                setSupplier(po.supplier_id, po.supplier_name || '', po.supplier_state || '');
              }
              poItems.forEach((item, idx) => {
                addLineItem({
                  ...EMPTY_LINE,
                  medicineId: item.medicine_id,
                  medicineName: item.medicine_name || '',
                  qty: item.required_qty || 0,
                  batchNo: genBatchNo(idx),
                });
              });
            }
          } catch (err) {
            console.error('[PurchaseFormPage] PO pre-fill failed:', err);
          }
        })();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Load pending orders for the link-to-order dropdown
  useEffect(() => {
    if (!id) {
      inventoryService.getPendingPurchaseOrders()
        .then(setPendingOrders)
        .catch(() => setPendingOrders([]));
    }
  }, [id]);

  const validate = () => {
    if (!supplierId) {
      showToast({ message: t('purchases.selectSupplier'), type: 'error' });
      return false;
    }
    if (lineItems.length === 0) {
      showToast({ message: t('purchases.addLine'), type: 'error' });
      return false;
    }
    for (let i = 0; i < lineItems.length; i++) {
      const line = lineItems[i];
      if (!line.medicineId) {
        showToast({ message: `Item #${i + 1}: ${t('purchases.selectMedicine')}`, type: 'error' });
        return false;
      }
      if (!line.batchNo || !line.batchNo.trim()) {
        showToast({ message: `Item #${i + 1}: ${t('medicines.batchNo')} is required`, type: 'error' });
        return false;
      }
      if (!line.expiryDate) {
        showToast({ message: `Item #${i + 1}: ${t('medicines.expiryDate')} is required`, type: 'error' });
        return false;
      }
      if (!line.qty || line.qty <= 0) {
        showToast({ message: `Item #${i + 1}: Qty must be > 0`, type: 'error' });
        return false;
      }
      if (!line.purchaseRate || line.purchaseRate <= 0) {
        showToast({ message: `Item #${i + 1}: ${t('medicines.purchaseRate')} is required`, type: 'error' });
        return false;
      }
      if (!line.mrp || line.mrp <= 0) {
        showToast({ message: `Item #${i + 1}: ${t('medicines.mrp')} is required`, type: 'error' });
        return false;
      }
    }
    return true;
  };

  const handleSave = async () => {
    if (!validate()) return;
    try {
      const result = await savePurchase(id || null);
      clearAllToasts();
      showToast({ message: t('purchases.saved'), type: 'success' });
      navigate(`/purchases/${result.purchase.id}`, { replace: true });
    } catch (err) {
      console.error('[PurchaseFormPage] Save error:', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  const handleAddLine = () => {
    addLineItem({ ...EMPTY_LINE });
  };

  const handleSelectOrder = async (order) => {
    setLinkedPo(order.id, order.po_number);
    if (!supplierId && order.supplier_id) {
      setSupplier(order.supplier_id, order.supplier_name || '', '');
    }
    setOrdersDropdownOpen(false);
    // Pre-fill line items from PO
    try {
      const poItems = await inventoryService.getPurchaseOrderItems(order.id);
      poItems.forEach((item, idx) => {
        addLineItem({
          ...EMPTY_LINE,
          medicineId: item.medicine_id,
          medicineName: item.medicine_name || '',
          qty: item.required_qty || 0,
          batchNo: genBatchNo(idx),
        });
      });
    } catch (err) {
      console.error('[PurchaseFormPage] PO item pre-fill failed:', err);
    }
  };

  const handleClearLinkedOrder = () => {
    setLinkedPo(null, '');
  };

  if (isLoadingEdit) {
    return (
      <div className="flex flex-col min-h-screen items-center justify-center text-neutral-muted">
        <svg className="w-6 h-6 animate-spin mb-2" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
        </svg>
        <span className="text-sm">Loading purchase...</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen">
      <div className="p-4 pb-2 flex-1">
        {/* Back button */}
        <BackButton className="mb-3" label={id ? 'Purchases' : undefined} />

        <h1 className="text-lg font-semibold text-neutral-text mb-3">
          {id ? 'Edit Receipt' : isOpeningStock ? 'Opening Stock Entry' : 'Receive Stock'}
        </h1>

        {isOpeningStock && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 mb-3">
            <p className="text-xs font-medium text-primary">Opening Stock Mode</p>
            <p className="text-[10px] text-neutral-muted mt-0.5">
              Recording historical stock on hand. This will not affect the supplier's outstanding balance.
            </p>
          </div>
        )}

        {/* Header Fields */}
        <div className="flex flex-col gap-3 mb-4">
          <SupplierSearchDropdown
            value={supplierName}
            onSelect={(id, name, state) => { setSupplier(id, name, state); setOcrSuggestName(null); }}
            returnTo="/purchases/new"
            suggestName={!supplierId ? ocrSuggestName : null}
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">
                {t('purchases.invoiceNo')} <span className="text-neutral-muted font-normal">(auto-generated)</span>
              </label>
              <input
                type="text"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                className="input-field text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">
                {t('purchases.invoiceDate')}
              </label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="input-field text-sm"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-field text-sm"
              placeholder="Optional notes..."
            />
          </div>

          {/* Link to Order */}
          {!id && (
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">
                {t('purchases.linkToOrder')}
              </label>
              {linkedPoId ? (
                <div className="flex items-center gap-2 p-2.5 rounded-lg border border-primary/30 bg-primary/5">
                  <svg className="w-4 h-4 text-primary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="flex-1 text-sm font-medium text-primary">{linkedPoNumber}</span>
                  <button
                    type="button"
                    onClick={handleClearLinkedOrder}
                    className="text-neutral-muted hover:text-danger"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOrdersDropdownOpen(!ordersDropdownOpen)}
                    className="w-full input-field text-sm text-left text-neutral-muted flex items-center justify-between"
                  >
                    <span>Select pending order...</span>
                    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  {ordersDropdownOpen && (
                    <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white border border-neutral-border rounded-lg shadow-lg max-h-48 overflow-y-auto">
                      {pendingOrders.length === 0 ? (
                        <p className="text-sm text-neutral-muted text-center py-4">No pending orders</p>
                      ) : (
                        pendingOrders.map((order) => (
                          <button
                            key={order.id}
                            type="button"
                            onClick={() => handleSelectOrder(order)}
                            className="w-full text-left px-3 py-2.5 hover:bg-neutral-surface/50 text-sm border-b border-neutral-border/50 last:border-0"
                          >
                            <div className="font-semibold text-neutral-text">{order.po_number}</div>
                            <div className="text-xs text-neutral-muted">{order.supplier_name || '—'}</div>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Line Items */}
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-neutral-text">
            {t('purchases.lineItems')} ({lineItems.length})
          </h2>
          <button
            type="button"
            onClick={handleAddLine}
            className="text-xs text-primary font-medium flex items-center gap-1"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            {t('purchases.addLine')}
          </button>
        </div>

        <div className="flex flex-col gap-2 mb-4">
          {lineItems.map((item, index) => (
            <PurchaseLineItemRow
              key={index}
              item={item}
              index={index}
              pharmacyState={pharmacyState}
              supplierState={supplierState}
              showScheme={showScheme}
              onUpdate={updateLineItem}
              onRemove={removeLineItem}
            />
          ))}
          {lineItems.length === 0 && (
            <button
              type="button"
              onClick={handleAddLine}
              className="card p-6 flex flex-col items-center justify-center text-neutral-muted"
            >
              <svg className="w-8 h-8 mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              <span className="text-sm">{t('purchases.addLine')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Footer */}
      <PurchaseSummaryFooter
        subtotal={subtotal}
        totalDiscount={totalDiscount}
        taxableTotal={taxableTotal}
        gstBreakdown={gstBreakdown}
        billDiscountType={billDiscountType}
        billDiscountValue={billDiscountValue}
        billDiscountAmount={billDiscountAmount}
        onBillDiscountChange={(value) => setBillDiscount(billDiscountType, value)}
        onBillDiscountTypeChange={(type) => setBillDiscount(type, 0)}
        grandTotal={grandTotal}
        paymentAmount={paymentAmount}
        paymentMode={paymentMode}
        paymentStatus={paymentStatus}
        onPaymentChange={setPaymentAmount}
        onPaymentModeChange={setPaymentMode}
        onSave={handleSave}
        isSaving={isSaving}
        disabled={lineItems.length === 0}
      />
    </div>
  );
}
