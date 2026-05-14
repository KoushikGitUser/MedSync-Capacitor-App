import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import inventoryService from '@/services/inventory.service';
import usePharmacyStore from '@/stores/pharmacyStore';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import BackButton from '@/components/common/BackButton';
import { formatCurrency } from '@/utils/money';

export default function PurchaseOrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const pharmacy = usePharmacyStore((s) => s.pharmacy);

  const [po, setPo] = useState(null);
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [poData, poItems] = await Promise.all([
          inventoryService.getPurchaseOrderById(id),
          inventoryService.getPurchaseOrderItems(id),
        ]);
        setPo(poData);
        setItems(poItems);
      } catch (err) {
        console.error('[PurchaseOrderDetailPage] Load error:', err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [id]);

  const handleCancel = async () => {
    setIsCancelling(true);
    try {
      await inventoryService.cancelPurchaseOrder(id);
      navigate('/purchases', { replace: true });
    } catch (err) {
      console.error('[PurchaseOrderDetailPage] Cancel error:', err);
      setConfirmCancel(false);
    } finally {
      setIsCancelling(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!po) return;
    setIsPdfLoading(true);
    try {
      const { exportPDF } = await import('@/utils/pdf-export');
      const today = new Date().toISOString().slice(0, 10);
      const columns = [
        { key: 'medicine_name', labelKey: 'Medicine',    type: 'text' },
        { key: 'required_qty',  labelKey: 'Order Qty',   type: 'number' },
        { key: 'estimated_rate',labelKey: 'Rate (₹)',    type: 'currency' },
        { key: 'amount',        labelKey: 'Amount (₹)',  type: 'currency' },
      ];
      const rows = items.map((i) => ({
        ...i,
        amount: (i.required_qty || 0) * (i.estimated_rate || 0),
      }));
      const total = rows.reduce((s, r) => s + r.amount, 0);
      rows.push({ medicine_name: 'TOTAL', required_qty: '', estimated_rate: '', amount: total });
      await exportPDF(`${po.po_number}-${today}`, columns, rows, {
        title: `Purchase Order — ${po.po_number}`,
        pharmacy,
        dateFrom: `Supplier: ${po.supplier_name || 'N/A'}`,
        dateTo: `Date: ${today}`,
      });
    } catch (err) {
      console.error('[PurchaseOrderDetailPage] PDF error:', err);
    } finally {
      setIsPdfLoading(false);
    }
  };

  if (isLoading) {
    return <div className="flex justify-center items-center min-h-screen"><LoadingSpinner /></div>;
  }

  if (!po) {
    return (
      <div className="p-4 text-center text-neutral-muted text-sm mt-16">
        Order not found.
        <button onClick={() => navigate('/purchases')} className="block mx-auto mt-4 text-primary font-medium">
          Back to Purchases
        </button>
      </div>
    );
  }

  const poDate = po.po_date ? new Date(po.po_date).toLocaleDateString('en-IN') : '—';
  const estimatedTotal = items.reduce((s, i) => s + (i.required_qty || 0) * (i.estimated_rate || 0), 0);
  const isPending = po.status === 'pending';

  return (
    <div className="flex flex-col min-h-screen">
      <div className="p-4 pb-32">
        {/* Header */}
        <BackButton to="/purchases" className="mb-4" />

        <div className="flex items-start justify-between mb-4">
          <div>
            <h1 className="text-lg font-semibold text-neutral-text">{po.po_number}</h1>
            <p className="text-sm text-neutral-muted mt-0.5">{po.supplier_name || '—'}</p>
            <p className="text-xs text-neutral-muted mt-0.5">{poDate}</p>
          </div>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full uppercase ${
            isPending
              ? 'text-warning bg-warning/10'
              : 'text-success bg-success/10'
          }`}>
            {po.status}
          </span>
        </div>

        {po.notes && (
          <div className="card px-3 py-2 mb-4 text-sm text-neutral-muted">
            {po.notes}
          </div>
        )}

        {/* Items */}
        <h2 className="text-sm font-semibold text-neutral-text mb-2">
          Items ({items.length})
        </h2>
        <div className="flex flex-col gap-2 mb-4">
          {items.map((item) => {
            const amount = (item.required_qty || 0) * (item.estimated_rate || 0);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(`/medicines/${item.medicine_id}`)}
                className="card px-3 py-2.5 w-full text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-neutral-text flex-1">{item.medicine_name}</p>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {amount > 0 && (
                      <p className="text-sm font-semibold text-neutral-text">{formatCurrency(amount)}</p>
                    )}
                    <svg className="w-4 h-4 text-neutral-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </div>
                </div>
                <div className="flex items-center gap-3 mt-1">
                  <span className="text-xs text-neutral-muted">Qty: {item.required_qty}</span>
                  {item.estimated_rate > 0 && (
                    <span className="text-xs text-neutral-muted">Rate: {formatCurrency(item.estimated_rate)}</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {estimatedTotal > 0 && (
          <div className="flex justify-between items-center px-1 py-2 border-t border-neutral-border">
            <span className="text-sm font-medium text-neutral-text">Estimated Total</span>
            <span className="text-sm font-bold text-neutral-text">{formatCurrency(estimatedTotal)}</span>
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-neutral-border p-3 flex flex-col gap-2">
        {isPending && !confirmCancel && (
          <button
            onClick={() => navigate(`/purchases/new?poId=${id}`)}
            className="w-full btn-primary text-sm font-semibold py-3 flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
            Receive Stock Against This Order
          </button>
        )}

        {isPending && !confirmCancel && (
          <button
            onClick={handleDownloadPdf}
            disabled={isPdfLoading}
            className="w-full py-2.5 rounded-lg border border-neutral-border text-sm font-medium text-neutral-text flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
            {isPdfLoading ? 'Generating...' : 'Download PO as PDF'}
          </button>
        )}

        {isPending && !confirmCancel && (
          <button
            onClick={() => setConfirmCancel(true)}
            className="w-full py-2 text-sm font-medium text-danger"
          >
            Cancel Order
          </button>
        )}

        {isPending && confirmCancel && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-center text-neutral-text font-medium">Cancel {po.po_number}?</p>
            <p className="text-xs text-center text-neutral-muted">This order will be marked as cancelled and removed from the pending list.</p>
            <div className="flex gap-2 mt-1">
              <button
                onClick={() => setConfirmCancel(false)}
                className="flex-1 py-2.5 rounded-lg border border-neutral-border text-sm font-medium text-neutral-text"
              >
                Keep Order
              </button>
              <button
                onClick={handleCancel}
                disabled={isCancelling}
                className="flex-1 py-2.5 rounded-lg bg-danger text-white text-sm font-semibold disabled:opacity-60"
              >
                {isCancelling ? 'Cancelling...' : 'Yes, Cancel'}
              </button>
            </div>
          </div>
        )}

        {!isPending && (
          <button
            onClick={handleDownloadPdf}
            disabled={isPdfLoading}
            className="w-full py-2.5 rounded-lg border border-neutral-border text-sm font-medium text-neutral-text flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
            {isPdfLoading ? 'Generating...' : 'Download PO as PDF'}
          </button>
        )}
      </div>
    </div>
  );
}
