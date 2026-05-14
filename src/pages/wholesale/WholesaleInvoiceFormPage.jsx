import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import useWholesaleInvoiceForm from '@/hooks/useWholesaleInvoiceForm';
import PartySearchDropdown from '@/components/wholesale/PartySearchDropdown';
import WholesaleLineItemRow from '@/components/wholesale/WholesaleLineItemRow';
import WholesaleInvoiceSummary from '@/components/wholesale/WholesaleInvoiceSummary';
import usePharmacyStore from '@/stores/pharmacyStore';
import wholesaleService from '@/services/wholesale.service';
import orderService from '@/services/order.service';
import partyService from '@/services/party.service';
import b2bService from '@/services/b2b.service';
import BackButton from '@/components/common/BackButton';
import { formatCurrency } from '@/utils/money';

export default function WholesaleInvoiceFormPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const pharmacyState = pharmacy?.state_code || pharmacy?.state || '';

  const {
    partyId,
    partyName,
    partyState,
    invoiceDate,
    paymentMode,
    ewayBillNo,
    lineItems,
    notes,
    isSaving,
    subtotal,
    totalDiscount,
    totalCGST,
    totalSGST,
    totalIGST,
    grandTotal,
    paymentStatus,
    showEwayBill,
    partyCreditLimit,
    partyOutstanding,
    isCreditLimitExceeded,
    setParty,
    setInvoiceDate,
    setPaymentMode,
    setEwayBillNo,
    addLineItem,
    updateLineItem,
    updateLineItemWithScheme,
    removeLineItem,
    setNotes,
    resetForm,
    searchMedicineForSale,
    addMedicineByFIFO,
    saveInvoice,
  } = useWholesaleInvoiceForm();

  const [medQuery, setMedQuery] = useState('');
  const [medResults, setMedResults] = useState([]);
  const [synonymMatch, setSynonymMatch] = useState(null);
  const [isSearching, setIsSearching] = useState(false);

  // B2B share dialog
  const [shareDialog, setShareDialog] = useState(null); // { invoiceId, connectionId, partnerName, amount }
  const [isSharing, setIsSharing] = useState(false);

  // On mount: reset form, then pre-fill from order state, OCR state, or URL params
  useEffect(() => {
    resetForm();

    const navState = location.state;

    if (navState?.fromOrder) {
      // Pre-fill party from order
      if (navState.partyId && navState.partyName) {
        setParty(navState.partyId, navState.partyName, navState.partyState || '', '');
      }
      // Pre-fill line items from pending order items (async)
      (async () => {
        for (const item of (navState.pendingItems || [])) {
          const pendingQty = item.qty - (item.invoiced_qty || 0);
          if (pendingQty <= 0) continue;
          const batch = await wholesaleService.getFIFOBatch(item.medicine_id);
          if (!batch) continue;
          addLineItem({
            medicineId: item.medicine_id,
            medicineName: item.medicine_name,
            hsnCode: '',
            gstPercent: item.gst_percent || 0,
            batchId: batch.id,
            batchNo: batch.batch_no,
            expiryDate: batch.expiry_date || '',
            mrp: batch.mrp || 0,
            sellingRate: item.selling_rate || batch.selling_rate || batch.mrp || 0,
            qty: Math.min(pendingQty, batch.stock_qty),
            freeQty: 0,
            tradeDiscount: 0,
            stockBefore: batch.stock_qty,
            maxQty: batch.stock_qty,
          });
        }
      })();
      return;
    }

    if (navState?.fromOcr && navState?.ocrData) {
      // Pre-fill party name from OCR (no ID — user must confirm/search)
      if (navState.ocrData.partyName) {
        // Set name only; user will use the party search dropdown to confirm the match
        setParty(null, navState.ocrData.partyName, '', '');
      }
      // Pre-fill line items from OCR scan using FIFO batch selection (async)
      (async () => {
        for (const item of (navState.ocrData.items || [])) {
          const { lineItem, error } = await addMedicineByFIFO({
            id: item.medicineId,
            name: item.medicineName,
          });
          if (error || !lineItem) continue;
          // Override qty and sellingRate from OCR if provided
          addLineItem({
            ...lineItem,
            qty: item.qty || lineItem.qty,
            sellingRate: item.sellingRate || lineItem.sellingRate,
          });
        }
      })();
      // Clear state to prevent re-applying on back-navigation
      navigate(location.pathname, { replace: true, state: null });
      return;
    }

    // Pre-fill party from URL params (when navigating from PartyDetailPage)
    const pid = searchParams.get('partyId');
    const pname = searchParams.get('partyName');
    const pstate = searchParams.get('partyState');
    if (pid && pname) {
      setParty(pid, pname, pstate, '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMedSearch = useCallback(async (q) => {
    setMedQuery(q);
    if (q.length < 2) {
      setMedResults([]);
      setSynonymMatch(null);
      return;
    }
    setIsSearching(true);
    try {
      const { medicines, synonymMatch: syn } = await searchMedicineForSale(q);
      setMedResults(medicines);
      setSynonymMatch(syn || null);
    } finally {
      setIsSearching(false);
    }
  }, [searchMedicineForSale]);

  const handleAddMedicine = useCallback(async (medicine) => {
    setMedQuery('');
    setMedResults([]);
    setSynonymMatch(null);
    const { lineItem, error } = await addMedicineByFIFO(medicine);
    if (error) {
      showToast({ message: error, type: 'error' });
      return;
    }
    addLineItem(lineItem);
  }, [addMedicineByFIFO, addLineItem, showToast]);

  const validate = () => {
    if (!partyId) {
      showToast({ message: t('wholesale.partyRequired'), type: 'error' });
      return false;
    }
    if (lineItems.length === 0) {
      showToast({ message: t('wholesale.addLine'), type: 'error' });
      return false;
    }
    for (let i = 0; i < lineItems.length; i++) {
      const line = lineItems[i];
      if (!line.qty || line.qty <= 0) {
        showToast({ message: `Item #${i + 1}: Qty must be > 0`, type: 'error' });
        return false;
      }
      if (!line.sellingRate || line.sellingRate <= 0) {
        showToast({ message: `Item #${i + 1}: ${t('wholesale.sellingRate')} is required`, type: 'error' });
        return false;
      }
    }
    if (showEwayBill && !ewayBillNo.trim()) {
      showToast({ message: t('wholesale.ewayBillHint'), type: 'error' });
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!validate()) return;
    try {
      const result = await saveInvoice();

      // If converted from a sales order, update invoiced_qty on the order items
      const orderState = location.state;
      if (orderState?.fromOrder && result?.items?.length) {
        const invoicedMap = (orderState.pendingItems || [])
          .map((oi) => {
            const invoiceItem = result.items.find((ii) => ii.medicine_id === oi.medicine_id);
            return invoiceItem ? { orderItemId: oi.id, qty: invoiceItem.qty } : null;
          })
          .filter(Boolean);
        if (invoicedMap.length > 0) {
          await orderService.recordInvoicing(orderState.fromOrder, invoicedMap);
        }
      }

      showToast({ message: t('wholesale.invoiceSaved'), type: 'success' });

      // Check if the party is linked to a B2B connection
      if (partyId) {
        try {
          const partyRecord = await partyService.getPartyById(partyId);
          if (partyRecord?.connection_id) {
            const isAutoShare = localStorage.getItem('medsync:b2b_auto_share') === '1';
            if (isAutoShare) {
              // Auto-share without dialog
              try {
                await b2bService.shareInvoice(result.invoice.id, partyRecord.connection_id);
                showToast({ message: `Invoice shared with ${partyName}`, type: 'success' });
              } catch {
                showToast({ message: 'Saved, but auto-share failed.', type: 'error' });
              }
            } else {
              setShareDialog({
                invoiceId: result.invoice.id,
                connectionId: partyRecord.connection_id,
                partnerName: partyName,
                amount: result.invoice.net_amount,
              });
              return; // Don't navigate yet — wait for share dialog response
            }
          }
        } catch {
          // If party lookup fails, just navigate normally
        }
      }

      navigate(`/wholesale/invoices/${result.invoice.id}`, { replace: true });
    } catch (err) {
      console.error('[WholesaleInvoiceFormPage] Save error:', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  const handleShareConfirm = async () => {
    if (!shareDialog) return;
    setIsSharing(true);
    try {
      await b2bService.shareInvoice(shareDialog.invoiceId, shareDialog.connectionId);
      showToast({ message: 'Invoice shared successfully.', type: 'success' });
    } catch (err) {
      console.error('[WholesaleInvoiceFormPage] Share error:', err);
      showToast({ message: 'Saved, but share failed. You can retry from the invoice.', type: 'error' });
    } finally {
      setIsSharing(false);
      navigate(`/wholesale/invoices/${shareDialog.invoiceId}`, { replace: true });
      setShareDialog(null);
    }
  };

  const handleShareDismiss = () => {
    if (!shareDialog) return;
    navigate(`/wholesale/invoices/${shareDialog.invoiceId}`, { replace: true });
    setShareDialog(null);
  };

  return (
    <div className="flex flex-col min-h-screen">
      <div className="p-4 pb-2 flex-1">
        {/* Back */}
        <button
          onClick={() => { resetForm(); navigate(-1); }}
          className="flex items-center gap-1 text-sm text-primary font-medium mb-3"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {t('common.back')}
        </button>

        <h1 className="text-lg font-semibold text-neutral-text mb-3">
          {t('wholesale.newInvoice')}
        </h1>

        {/* Header Fields */}
        <div className="flex flex-col gap-3 mb-4">
          <PartySearchDropdown
            value={partyName}
            onSelect={setParty}
            returnTo="/wholesale/invoices/new"
          />

          {/* Credit limit warning */}
          {isCreditLimitExceeded && (
            <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-700 font-medium">
              {t('wholesale.creditLimitExceeded', { limit: (partyCreditLimit / 100).toFixed(2), outstanding: (partyOutstanding / 100).toFixed(2) })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">
                {t('wholesale.invoiceDate')}
              </label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="input-field text-sm"
              />
            </div>
          </div>

          {/* E-way Bill (shown when total > ₹50K) */}
          {showEwayBill && (
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">
                {t('wholesale.ewayBill')} <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                value={ewayBillNo}
                onChange={(e) => setEwayBillNo(e.target.value)}
                placeholder="12-digit E-way Bill No."
                className="input-field text-sm"
              />
              <p className="text-[10px] text-neutral-muted mt-0.5">{t('wholesale.ewayBillHint')}</p>
            </div>
          )}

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
        </div>

        {/* Medicine Search */}
        <div className="mb-3">
          <div className="relative">
            <input
              type="text"
              value={medQuery}
              onChange={(e) => handleMedSearch(e.target.value)}
              placeholder="Search medicine to add..."
              className="input-field text-sm pr-8"
            />
            {isSearching && (
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-muted text-xs">...</span>
            )}
          </div>
          {medQuery.length >= 2 && !isSearching && (
            <div className="mt-1 bg-white border border-neutral-border rounded-lg shadow max-h-48 overflow-y-auto z-40 relative">
              {synonymMatch && medResults.length > 0 && (
                <div className="px-3 py-1.5 bg-blue-50 text-xs text-blue-600 border-b border-blue-100">
                  Showing results for &ldquo;{synonymMatch}&rdquo;
                </div>
              )}
              {medResults.map((med) => (
                <button
                  key={med.id}
                  type="button"
                  onClick={() => handleAddMedicine(med)}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-neutral-surface/50 border-b border-neutral-border/50 last:border-0"
                >
                  <span className="font-semibold text-neutral-text">{med.name}</span>
                  {med.generic_name && (
                    <span className="text-neutral-muted text-xs ml-2">{med.generic_name}</span>
                  )}
                  <span className="text-xs text-green-600 ml-2">Stock: {med.total_stock ?? 0}</span>
                </button>
              ))}
              {medResults.length === 0 && (
                <>
                  <p className="text-xs text-neutral-muted px-3 py-2">
                    No results for &ldquo;{medQuery}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate(`/medicines/new?name=${encodeURIComponent(medQuery)}&from=search`)}
                    className="w-full text-left px-3 py-2 text-sm text-primary font-medium hover:bg-primary/5 border-t border-neutral-border/50 flex items-center gap-1.5"
                  >
                    <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                    Add &ldquo;{medQuery}&rdquo; as new medicine
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Line Items */}
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-neutral-text">
            {t('wholesale.invoices')} Items ({lineItems.length})
          </h2>
        </div>

        <div className="flex flex-col gap-2 mb-32">
          {lineItems.map((item, index) => (
            <WholesaleLineItemRow
              key={index}
              item={item}
              index={index}
              pharmacyState={pharmacyState}
              partyState={partyState}
              onUpdate={updateLineItemWithScheme}
              onRemove={removeLineItem}
            />
          ))}
          {lineItems.length === 0 && (
            <div className="card p-6 flex flex-col items-center justify-center text-neutral-muted">
              <svg className="w-8 h-8 mb-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              <span className="text-sm">Search and add medicines above</span>
            </div>
          )}
        </div>
      </div>

      {/* Footer */}
      <WholesaleInvoiceSummary
        subtotal={subtotal}
        totalDiscount={totalDiscount}
        totalCGST={totalCGST}
        totalSGST={totalSGST}
        totalIGST={totalIGST}
        grandTotal={grandTotal}
        paymentMode={paymentMode}
        paymentStatus={paymentStatus}
        onPaymentModeChange={setPaymentMode}
        onSave={handleSave}
        isSaving={isSaving}
        disabled={lineItems.length === 0}
      />

      {/* B2B Share Confirmation Bottom Sheet */}
      {shareDialog && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/40" onClick={handleShareDismiss} />
          <div className="relative bg-white rounded-t-2xl p-5 pb-safe-bottom">
            <h3 className="text-base font-semibold text-neutral-text mb-1">
              Share with {shareDialog.partnerName}?
            </h3>
            <p className="text-sm text-neutral-muted mb-4">
              They&rsquo;ll see this invoice as a pending GRN ({formatCurrency(shareDialog.amount)}).
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleShareDismiss}
                className="flex-1 py-3 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text"
              >
                Skip
              </button>
              <button
                onClick={handleShareConfirm}
                disabled={isSharing}
                className="flex-1 py-3 bg-primary text-white rounded-lg text-sm font-semibold disabled:opacity-60"
              >
                {isSharing ? 'Sharing...' : 'Share'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
