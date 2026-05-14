import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import BackButton from '@/components/common/BackButton';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import wholesaleService from '@/services/wholesale.service';
import deliveryService from '@/services/delivery.service';
import partyService from '@/services/party.service';
import b2bService from '@/services/b2b.service';
import usePharmacyStore from '@/stores/pharmacyStore';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';
import CategoryBadge from '@/components/wholesale/CategoryBadge';
import { downloadWholesaleInvoicePDF, viewWholesaleInvoicePDF } from '@/utils/wholesale-invoice-pdf';
import thermalPrintService from '@/services/thermal-print.service';
import PrintOptions from '@/components/common/PrintOptions';

function SummaryRow({ label, value, isTotal, isDanger }) {
  return (
    <div className={`flex justify-between py-1 ${isTotal ? 'border-t border-neutral-border/50 mt-1 pt-2' : ''}`}>
      <span className={`text-xs ${isTotal ? 'font-semibold text-neutral-text' : 'text-neutral-muted'}`}>{label}</span>
      <span className={`text-xs font-mono ${isTotal ? 'font-bold text-neutral-text' : ''} ${isDanger ? 'text-danger' : ''}`}>
        {value}
      </span>
    </div>
  );
}

function PaymentBadge({ status }) {
  const colors = {
    paid: 'bg-green-100 text-green-700',
    partial: 'bg-amber-100 text-amber-700',
    unpaid: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${colors[status] || colors.unpaid}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export default function WholesaleInvoiceDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const pharmacy = usePharmacyStore((s) => s.pharmacy);

  const [invoice, setInvoice] = useState(null);
  const [items, setItems] = useState([]);
  const [party, setParty] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [b2bTransaction, setB2bTransaction] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDispatchForm, setShowDispatchForm] = useState(false);

  // Edit header
  const [showEditForm, setShowEditForm] = useState(false);
  const [editForm, setEditForm] = useState({ notes: '', eway_bill_no: '', invoice_date: '' });
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Return / Credit Note
  const [showReturnForm, setShowReturnForm] = useState(false);
  const [returnSelections, setReturnSelections] = useState({});
  const [returnReason, setReturnReason] = useState('');
  const [isSavingReturn, setIsSavingReturn] = useState(false);
  const [dispatchMode, setDispatchMode] = useState('own_vehicle');
  const [dispatchForm, setDispatchForm] = useState({
    vehicleNo: '', driverName: '', lrNo: '',
    courierName: '', trackingNo: '', expectedDelivery: '',
    contactPerson: '', pickupDate: '',
  });
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchSelections, setDispatchSelections] = useState({});

  useEffect(() => {
    wholesaleService.getInvoiceDetail(id).then((result) => {
      if (result) {
        setInvoice(result.invoice);
        setItems(result.items);
        if (result.invoice?.party_id) {
          partyService.getPartyById(result.invoice.party_id).then(setParty);
        }
        if (result.invoice?.b2b_transaction_id) {
          b2bService.getTransactionDetail(result.invoice.b2b_transaction_id)
            .then((d) => setB2bTransaction(d?.transaction || null))
            .catch(() => {});
        }
      }
      setIsLoading(false);
    }).catch((err) => {
      console.error('[WholesaleInvoiceDetailPage] load:', err);
      setIsLoading(false);
      showToast({ message: t('toast.loadFailed'), type: 'error' });
    });
    deliveryService.getDeliveryByInvoiceId(id).then((d) => setDelivery(d)).catch(() => {});
  }, [id]);

  const handleOpenDispatch = () => {
    // Pre-select all items with their full qty
    const init = {};
    items.forEach((item) => {
      init[item.id] = { selected: true, qty: item.qty };
    });
    setDispatchSelections(init);
    setShowDispatchForm(true);
  };

  const handleDispatch = async () => {
    const selectedItems = items
      .filter((item) => dispatchSelections[item.id]?.selected && (dispatchSelections[item.id]?.qty || 0) > 0)
      .map((item) => ({
        invoice_item_id: item.id,
        medicine_name: item.medicine_name,
        dispatched_qty: dispatchSelections[item.id].qty,
      }));

    if (selectedItems.length === 0) {
      showToast({ message: t('wholesale.selectAtleastOne'), type: 'error' });
      return;
    }

    setIsDispatching(true);
    try {
      const d = await deliveryService.createDelivery({
        invoiceId: id,
        dispatchMode,
        vehicleNo: dispatchForm.vehicleNo,
        driverName: dispatchForm.driverName,
        lrNo: dispatchForm.lrNo,
        courierName: dispatchForm.courierName,
        trackingNo: dispatchForm.trackingNo,
        expectedDelivery: dispatchForm.expectedDelivery,
        contactPerson: dispatchForm.contactPerson,
        dispatchDate: dispatchMode === 'self_pickup' ? (dispatchForm.pickupDate || undefined) : undefined,
        selectedItems,
      });
      setDelivery(d);
      setShowDispatchForm(false);
      showToast({ message: t('wholesale.dispatchCreated'), type: 'success' });
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsDispatching(false);
    }
  };

  const handleShare = async () => {
    const invoiceNo = invoice.local_invoice_no;
    const date = invoice.invoice_date;
    const amount = (invoice.net_amount / 100).toFixed(2);
    const partyName = invoice.party_name || party?.name || '';
    const phone = party?.phone || '';

    const text = `Invoice ${invoiceNo} dated ${date}\nParty: ${partyName}\nAmount: ₹${amount}\nBalance Due: ₹${((invoice.net_amount - (invoice.payment_amount || 0)) / 100).toFixed(2)}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: `Invoice ${invoiceNo}`, text });
        return;
      } catch {
        // fall through to WhatsApp deep-link
      }
    }

    // WhatsApp fallback
    const waPhone = phone.replace(/\D/g, '');
    const waUrl = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadPDF = async () => {
    setIsExporting(true);
    try {
      await downloadWholesaleInvoicePDF(invoice, items, party);
    } catch (err) {
      console.error('[WholesaleInvoiceDetailPage] PDF export failed', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleViewPDF = async () => {
    setIsExporting(true);
    try {
      await viewWholesaleInvoicePDF(invoice, items, party);
    } catch (err) {
      console.error('[WholesaleInvoiceDetailPage] PDF view failed', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleThermalPrint = () => {
    const w = 32;
    const center = (str) => {
      const s = String(str);
      return s.length >= w ? s.slice(0, w) : ' '.repeat(Math.floor((w - s.length) / 2)) + s;
    };
    const lines = [
      center(pharmacy?.name || 'INVOICE'),
      center(`Inv: ${invoice.local_invoice_no}`),
      center(formatDate(invoice.invoice_date)),
      '-'.repeat(w),
      `Party: ${(invoice.party_name || '').slice(0, w - 7)}`,
      '-'.repeat(w),
    ];
    for (const item of items) {
      lines.push((item.medicine_name || '').slice(0, w));
      const label = `  Qty:${item.qty}`;
      const amt = formatCurrency(item.total_amount);
      const gap = w - label.length - amt.length;
      lines.push(label + ' '.repeat(Math.max(1, gap)) + amt);
    }
    lines.push('-'.repeat(w));
    lines.push(center(`TOTAL: ${formatCurrency(invoice.net_amount)}`));
    thermalPrintService.printPreview(lines, w);
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this invoice?')) return;
    setIsDeleting(true);
    try {
      await wholesaleService.deleteInvoice(id);
      showToast({ message: 'Invoice deleted', type: 'success' });
      navigate('/wholesale/invoices');
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOpenEdit = () => {
    setEditForm({
      notes: invoice.notes || '',
      eway_bill_no: invoice.eway_bill_no || '',
      invoice_date: invoice.invoice_date || '',
    });
    setShowEditForm(true);
  };

  const handleSaveEdit = async () => {
    setIsSavingEdit(true);
    try {
      await wholesaleService.updateInvoice(id, {
        notes: editForm.notes,
        ewayBillNo: editForm.eway_bill_no,
        invoiceDate: editForm.invoice_date,
      });
      setInvoice((prev) => ({
        ...prev,
        notes: editForm.notes || null,
        eway_bill_no: editForm.eway_bill_no || null,
        invoice_date: editForm.invoice_date,
      }));
      setShowEditForm(false);
      showToast({ message: t('toast.saveSuccess'), type: 'success' });
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleCreateCreditNote = async () => {
    const selectedItems = items.filter(
      (item) => returnSelections[item.id]?.selected && (returnSelections[item.id]?.qty || 0) > 0
    );
    if (selectedItems.length === 0) {
      showToast({ message: t('wholesale.selectAtleastOne'), type: 'error' });
      return;
    }
    for (const item of selectedItems) {
      if (returnSelections[item.id].qty > item.qty) {
        showToast({ message: t('wholesale.invalidReturnQty'), type: 'error' });
        return;
      }
    }
    const returnItems = selectedItems.map((item) => ({
      ...item,
      return_qty: returnSelections[item.id].qty,
    }));
    setIsSavingReturn(true);
    try {
      await wholesaleService.createCreditNote({
        originalInvoiceId: id,
        partyId: invoice.party_id,
        pharmacyState: pharmacy?.state || '',
        partyState: party?.state || '',
        returnItems,
        returnReason,
      });
      showToast({ message: t('wholesale.creditNoteCreated'), type: 'success' });
      navigate('/wholesale/invoices?filter=creditNotes');
    } catch (err) {
      console.error('[WholesaleInvoiceDetailPage] Credit note failed', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSavingReturn(false);
    }
  };

  if (isLoading) {
    return <div className="p-4 text-neutral-muted text-sm">{t('common.loading')}</div>;
  }

  if (!invoice) {
    return <div className="p-4 text-neutral-muted text-sm">{t('common.noData')}</div>;
  }

  return (
    <div className="p-4 pb-24">
      <BackButton className="mb-3" />

      {/* Invoice Header */}
      <div className="card p-4 mb-4">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h1 className="text-base font-bold text-neutral-text">{invoice.local_invoice_no}</h1>
            <p className="text-xs text-neutral-muted mt-0.5">{formatDate(invoice.invoice_date)}</p>
          </div>
          <PaymentBadge status={invoice.payment_status} />
        </div>

        <div className="border-t border-neutral-border/50 pt-3">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-semibold text-neutral-text">{invoice.party_name}</p>
            <CategoryBadge category={invoice.party_category} />
          </div>
          {invoice.eway_bill_no && (
            <p className="text-xs text-neutral-muted mt-0.5">E-way: {invoice.eway_bill_no}</p>
          )}
          <p className="text-xs text-neutral-muted mt-0.5">Mode: {invoice.payment_mode}</p>

          {/* B2B share status pill */}
          {b2bTransaction && (() => {
            const s = b2bTransaction.status;
            if (s === 'pending') return (
              <span className="inline-block mt-2 text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                Shared — Awaiting GRN
              </span>
            );
            if (s === 'converted' || s === 'approved') return (
              <span className="inline-block mt-2 text-[10px] font-medium px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                GRN Created ✓ by Retailer
              </span>
            );
            if (s === 'rejected') return (
              <span className="inline-block mt-2 text-[10px] font-medium px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                Rejected — {b2bTransaction.rejection_reason || 'No reason given'}
              </span>
            );
            return null;
          })()}
        </div>
      </div>

      {/* Line Items */}
      <div className="card p-3 mb-4">
        <h2 className="text-sm font-semibold text-neutral-text mb-2">Items ({items.length})</h2>
        <div className="flex flex-col gap-2">
          {items.map((item, idx) => (
            <div key={item.id} className="border-b border-neutral-border/50 pb-2 last:border-0 last:pb-0">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-neutral-text">{item.medicine_name}</p>
                  <p className="text-[10px] text-neutral-muted">
                    Batch: {item.batch_no} · Exp: {item.expiry_date || '—'}
                  </p>
                </div>
                <p className="text-xs font-mono font-semibold">{formatCurrency(item.total_amount)}</p>
              </div>
              <div className="flex gap-3 text-[10px] text-neutral-muted mt-0.5">
                <span>Qty: {item.qty}{item.free_qty > 0 ? ` +${item.free_qty} free` : ''}</span>
                <span>Rate: {formatCurrency(item.selling_rate)}</span>
                {item.trade_discount > 0 && <span>Disc: {item.trade_discount}%</span>}
                <span>GST: {item.gst_percent}%</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Financial Summary */}
      <div className="card p-3 mb-4">
        <h2 className="text-sm font-semibold text-neutral-text mb-2">Summary</h2>
        <SummaryRow label={t('wholesale.subtotal')} value={formatCurrency(invoice.total_amount)} />
        {invoice.discount_amount > 0 && (
          <SummaryRow label={t('wholesale.totalDiscount')} value={`-${formatCurrency(invoice.discount_amount)}`} isDanger />
        )}
        {invoice.cgst_amount > 0 && <SummaryRow label="CGST" value={formatCurrency(invoice.cgst_amount)} />}
        {invoice.sgst_amount > 0 && <SummaryRow label="SGST" value={formatCurrency(invoice.sgst_amount)} />}
        {invoice.igst_amount > 0 && <SummaryRow label="IGST" value={formatCurrency(invoice.igst_amount)} />}
        <SummaryRow label={t('wholesale.grandTotal')} value={formatCurrency(invoice.net_amount)} isTotal />
        {invoice.payment_amount > 0 && (
          <SummaryRow label="Amount Paid" value={formatCurrency(invoice.payment_amount)} />
        )}
        {invoice.payment_status !== 'paid' && (
          <SummaryRow label="Balance Due" value={formatCurrency(invoice.net_amount - invoice.payment_amount)} isDanger />
        )}
      </div>

      {/* Notes */}
      {invoice.notes && (
        <div className="card p-3 mb-4">
          <p className="text-xs text-neutral-muted">Notes</p>
          <p className="text-sm text-neutral-text mt-0.5">{invoice.notes}</p>
        </div>
      )}

      {/* Delivery Status */}
      {delivery && (
        <div className="card p-3 mb-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-neutral-muted">Delivery</p>
              <p className="text-sm font-semibold text-neutral-text">{delivery.challan_no}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${delivery.status === 'delivered' ? 'bg-green-100 text-green-700' : delivery.status === 'returned' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>
                {delivery.status.charAt(0).toUpperCase() + delivery.status.slice(1)}
              </span>
              <button onClick={() => navigate(`/wholesale/deliveries/${delivery.id}`)} className="text-xs text-primary font-medium">
                View
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dispatch Form */}
      {showDispatchForm && (
        <div className="card p-3 mb-4">
          <h2 className="text-sm font-semibold text-neutral-text mb-3">{t('wholesale.dispatchDetails')}</h2>

          {/* Item selection for partial dispatch */}
          {items.length > 0 && (
            <div className="mb-4">
              <p className="text-xs font-semibold text-neutral-text mb-2">{t('wholesale.selectItemsToDispatch')}</p>
              <div className="flex flex-col gap-1.5">
                {items.map((item) => {
                  const sel = dispatchSelections[item.id] || { selected: false, qty: item.qty };
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center gap-2 p-2 rounded-lg border ${sel.selected ? 'border-primary bg-primary/5' : 'border-neutral-border'}`}
                    >
                      <input
                        type="checkbox"
                        checked={sel.selected}
                        onChange={(e) => setDispatchSelections((prev) => ({
                          ...prev,
                          [item.id]: { ...sel, selected: e.target.checked },
                        }))}
                        className="w-4 h-4 accent-primary flex-shrink-0"
                      />
                      <p className="text-xs font-semibold text-neutral-text flex-1 truncate">{item.medicine_name}</p>
                      {sel.selected && (
                        <input
                          type="number"
                          min="1"
                          max={item.qty}
                          value={sel.qty}
                          onChange={(e) => setDispatchSelections((prev) => ({
                            ...prev,
                            [item.id]: { ...sel, qty: Math.min(item.qty, Math.max(1, parseInt(e.target.value) || 1)) },
                          }))}
                          className="input-field text-sm text-center py-1 w-16 flex-shrink-0"
                        />
                      )}
                      <span className="text-[10px] text-neutral-muted flex-shrink-0">/{item.qty}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mode selector */}
          <div className="grid grid-cols-3 gap-2 mb-4">
            {[
              { key: 'own_vehicle', label: t('wholesale.dispatchMode.ownVehicle'), sub: t('wholesale.dispatchMode.ownVehicleSub') },
              { key: 'courier',     label: t('wholesale.dispatchMode.courier'),    sub: t('wholesale.dispatchMode.courierSub') },
              { key: 'self_pickup', label: t('wholesale.dispatchMode.selfPickup'), sub: t('wholesale.dispatchMode.selfPickupSub') },
            ].map(({ key, label, sub }) => (
              <button
                key={key}
                type="button"
                onClick={() => setDispatchMode(key)}
                className={`py-2 px-1 rounded-lg border transition-colors flex flex-col items-center gap-0.5 ${
                  dispatchMode === key
                    ? 'border-primary bg-primary text-white'
                    : 'border-neutral-border bg-white text-neutral-muted'
                }`}
              >
                <span className="text-xs font-semibold">{label}</span>
                <span className={`text-[10px] font-normal ${dispatchMode === key ? 'text-white/80' : 'text-neutral-muted'}`}>{sub}</span>
              </button>
            ))}
          </div>

          {/* Own Vehicle fields */}
          {dispatchMode === 'own_vehicle' && (
            <div className="flex flex-col gap-2">
              <input type="text" value={dispatchForm.vehicleNo} onChange={(e) => setDispatchForm((f) => ({ ...f, vehicleNo: e.target.value }))} className="input-field text-sm" placeholder={t('wholesale.vehicleNo')} />
              <input type="text" value={dispatchForm.driverName} onChange={(e) => setDispatchForm((f) => ({ ...f, driverName: e.target.value }))} className="input-field text-sm" placeholder={t('wholesale.driverName')} />
              <input type="text" value={dispatchForm.lrNo} onChange={(e) => setDispatchForm((f) => ({ ...f, lrNo: e.target.value }))} className="input-field text-sm" placeholder={t('wholesale.lrNo')} />
            </div>
          )}

          {/* Courier fields */}
          {dispatchMode === 'courier' && (
            <div className="flex flex-col gap-2">
              <input type="text" value={dispatchForm.courierName} onChange={(e) => setDispatchForm((f) => ({ ...f, courierName: e.target.value }))} className="input-field text-sm" placeholder={t('wholesale.courierName')} />
              <input type="text" value={dispatchForm.trackingNo} onChange={(e) => setDispatchForm((f) => ({ ...f, trackingNo: e.target.value }))} className="input-field text-sm" placeholder={t('wholesale.trackingNo')} />
              <div>
                <label className="block text-xs text-neutral-muted mb-1">{t('wholesale.expectedDelivery')}</label>
                <input type="date" value={dispatchForm.expectedDelivery} onChange={(e) => setDispatchForm((f) => ({ ...f, expectedDelivery: e.target.value }))} className="input-field text-sm" />
              </div>
            </div>
          )}

          {/* Self Pickup fields */}
          {dispatchMode === 'self_pickup' && (
            <div className="flex flex-col gap-2">
              <input type="text" value={dispatchForm.contactPerson} onChange={(e) => setDispatchForm((f) => ({ ...f, contactPerson: e.target.value }))} className="input-field text-sm" placeholder={t('wholesale.contactPerson')} />
              <div>
                <label className="block text-xs text-neutral-muted mb-1">{t('wholesale.pickupDate')}</label>
                <input type="date" value={dispatchForm.pickupDate} onChange={(e) => setDispatchForm((f) => ({ ...f, pickupDate: e.target.value }))} className="input-field text-sm" />
              </div>
            </div>
          )}

          <div className="flex gap-2 mt-3">
            <button onClick={() => setShowDispatchForm(false)} className="flex-1 px-4 py-2 border border-neutral-border rounded-lg text-sm text-neutral-text">{t('common.cancel')}</button>
            <button onClick={handleDispatch} disabled={isDispatching} className="btn-primary flex-1 text-sm">{isDispatching ? t('common.loading') : t('wholesale.dispatch')}</button>
          </div>
        </div>
      )}

      {/* Return / Credit Note Form */}
      {showReturnForm && (
        <div className="card p-3 mb-4">
          <h2 className="text-sm font-semibold text-neutral-text mb-3">{t('wholesale.selectItemsToReturn')}</h2>
          <div className="flex flex-col gap-2 mb-3">
            {items.map((item) => {
              const sel = returnSelections[item.id] || { selected: false, qty: 1 };
              return (
                <div
                  key={item.id}
                  className={`p-2 rounded-lg border transition-colors ${sel.selected ? 'border-primary bg-primary/5' : 'border-neutral-border bg-white'}`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={sel.selected}
                      onChange={(e) =>
                        setReturnSelections((prev) => ({
                          ...prev,
                          [item.id]: { ...sel, selected: e.target.checked },
                        }))
                      }
                      className="w-4 h-4 accent-primary flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-neutral-text truncate">{item.medicine_name}</p>
                      <p className="text-[10px] text-neutral-muted">
                        Batch: {item.batch_no} · {t('wholesale.returnQty')} max: {item.qty}
                      </p>
                    </div>
                    {sel.selected && (
                      <input
                        type="number"
                        min="1"
                        max={item.qty}
                        value={sel.qty}
                        onChange={(e) =>
                          setReturnSelections((prev) => ({
                            ...prev,
                            [item.id]: {
                              ...sel,
                              qty: Math.min(item.qty, Math.max(1, parseInt(e.target.value) || 1)),
                            },
                          }))
                        }
                        className="input-field text-sm text-center py-1 w-20 flex-shrink-0"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mb-3">
            <label className="block text-xs font-semibold text-neutral-text mb-1">{t('wholesale.returnReason')}</label>
            <input
              type="text"
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              className="input-field text-sm"
              placeholder="e.g. Damaged, expired, wrong item..."
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowReturnForm(false)}
              className="flex-1 px-4 py-2 border border-neutral-border rounded-lg text-sm text-neutral-text"
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={handleCreateCreditNote}
              disabled={isSavingReturn}
              className="btn-danger flex-1 text-sm"
            >
              {isSavingReturn ? t('common.loading') : t('wholesale.createCreditNote')}
            </button>
          </div>
        </div>
      )}

      {/* Inline Edit Form */}
      {showEditForm && (
        <div className="card p-4 flex flex-col gap-3 border border-primary/30">
          <h3 className="text-sm font-semibold text-neutral-text">{t('common.edit')} Invoice</h3>
          <div>
            <label className="block text-xs font-semibold text-neutral-text mb-1">{t('wholesale.invoiceDate')}</label>
            <input
              type="date"
              value={editForm.invoice_date}
              onChange={(e) => setEditForm((f) => ({ ...f, invoice_date: e.target.value }))}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-text mb-1">{t('wholesale.ewayBill')}</label>
            <input
              type="text"
              value={editForm.eway_bill_no}
              onChange={(e) => setEditForm((f) => ({ ...f, eway_bill_no: e.target.value }))}
              placeholder="E-way Bill No."
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-text mb-1">Notes</label>
            <input
              type="text"
              value={editForm.notes}
              onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Optional notes..."
              className="input-field text-sm"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowEditForm(false)}
              className="flex-1 px-4 py-2 border border-neutral-border rounded-lg text-sm text-neutral-text"
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={handleSaveEdit}
              disabled={isSavingEdit}
              className="btn-primary flex-1 text-sm"
            >
              {isSavingEdit ? t('common.loading') : t('common.save')}
            </button>
          </div>
        </div>
      )}

      {/* Print / Export Actions */}
      <PrintOptions
        onThermal={handleThermalPrint}
        onPdf={handleDownloadPDF}
        onView={handleViewPDF}
        pdfLoading={isExporting}
        viewLoading={isExporting}
        className="mb-3"
      />

      {/* Other Actions */}
      <div className="flex gap-2 flex-wrap">
        <button
          onClick={handleShare}
          className="flex-1 min-w-[100px] flex items-center justify-center gap-1.5 px-4 py-2.5 border border-green-500 rounded-lg text-sm font-medium text-green-600 bg-white"
        >
          <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
          </svg>
          {t('wholesale.shareWhatsApp')}
        </button>
        <button
          onClick={() => navigate('/wholesale/parties/' + invoice.party_id)}
          className="flex-1 min-w-[100px] px-4 py-2.5 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text bg-white"
        >
          {t('wholesale.viewParty')}
        </button>
        {!delivery && !showDispatchForm && (
          <button onClick={handleOpenDispatch} className="flex-1 min-w-[100px] px-4 py-2.5 border border-primary rounded-lg text-sm font-medium text-primary bg-white">
            {t('wholesale.dispatch')}
          </button>
        )}
        {!invoice.is_credit_note && !showReturnForm && (
          <button
            onClick={() => {
              setReturnSelections({});
              setReturnReason('');
              setShowReturnForm(true);
            }}
            className="flex-1 min-w-[100px] px-4 py-2.5 border border-warning rounded-lg text-sm font-medium text-warning bg-white"
          >
            {t('wholesale.return')}
          </button>
        )}
        {!invoice.is_credit_note && !showEditForm && (
          <button
            onClick={handleOpenEdit}
            className="flex-1 min-w-[100px] px-4 py-2.5 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text bg-white"
          >
            {t('common.edit')}
          </button>
        )}
        <button
          onClick={handleDelete}
          disabled={isDeleting}
          className="btn-danger text-sm px-4 py-2.5"
        >
          {t('common.delete')}
        </button>
      </div>
    </div>
  );
}
