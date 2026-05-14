import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import usePermissions from '@/hooks/usePermissions';
import { PERMISSIONS } from '@/constants/permissions';
import purchaseService from '@/services/purchase.service';
import supplierService from '@/services/supplier.service';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import BackButton from '@/components/common/BackButton';
import PaymentStatusBadge from '@/components/purchase/PaymentStatusBadge';
import useToast from '@/hooks/useToast';

export default function PurchaseDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { showToast } = useToast();

  const [purchase, setPurchase] = useState(null);
  const [items, setItems] = useState([]);
  const [supplier, setSupplier] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const detail = await purchaseService.getPurchaseDetail(id);
        if (detail) {
          setPurchase(detail.purchase);
          setItems(detail.items);
          if (detail.purchase?.supplier_id) {
            const sup = await supplierService.getSupplierDetail(detail.purchase.supplier_id);
            setSupplier(sup);
          }
        }
      } catch (err) {
        console.error('[PurchaseDetailPage] Load error:', err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [id]);

  const handleDownloadPDF = async () => {
    setIsExporting(true);
    try {
      const { downloadPurchaseInvoicePDF } = await import('@/utils/purchase-invoice-pdf');
      await downloadPurchaseInvoicePDF(purchase, items, supplier);
    } catch (err) {
      console.error('[PurchaseDetailPage] PDF export failed:', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsExporting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-4">
        <LoadingSpinner />
      </div>
    );
  }

  if (!purchase) {
    return (
      <div className="p-4">
        <p className="text-neutral-muted text-sm">{t('common.noData')}</p>
      </div>
    );
  }

  return (
    <div className="p-4 pb-8">
      {/* Back button */}
      <BackButton to="/purchases" className="mb-3" />

      {/* Header */}
      <div className="card p-4 mb-3">
        <div className="flex items-start justify-between mb-2">
          <div>
            <h1 className="text-lg font-semibold text-neutral-text">
              {purchase.supplier_name || '-'}
            </h1>
            <p className="text-xs text-neutral-muted">
              {t('purchases.invoiceNo')}: {purchase.invoice_no}
            </p>
            <p className="text-xs text-neutral-muted">
              {formatDate(purchase.invoice_date)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="text-lg font-semibold text-neutral-text">
              {formatCurrency(purchase.net_amount || 0)}
            </span>
            <PaymentStatusBadge status={purchase.payment_status} />
          </div>
        </div>

        {purchase.is_return === 1 && (
          <div className="bg-danger/10 text-danger text-xs font-medium px-2 py-1 rounded mt-2">
            Return / Debit Note — Reason: {purchase.return_reason || '-'}
          </div>
        )}

        {/* Summary */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-3 text-xs">
          <div className="flex justify-between">
            <span className="text-neutral-muted">{t('purchases.subtotal')}</span>
            <span>{formatCurrency(purchase.total_amount || 0)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-neutral-muted">{t('purchases.totalDiscount')}</span>
            <span>{formatCurrency(purchase.discount_amount || 0)}</span>
          </div>
          {purchase.cgst_amount > 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-muted">CGST</span>
              <span>{formatCurrency(purchase.cgst_amount)}</span>
            </div>
          )}
          {purchase.sgst_amount > 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-muted">SGST</span>
              <span>{formatCurrency(purchase.sgst_amount)}</span>
            </div>
          )}
          {purchase.igst_amount > 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-muted">IGST</span>
              <span>{formatCurrency(purchase.igst_amount)}</span>
            </div>
          )}
          {(purchase.bill_discount_amount || 0) > 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-muted">Bill Discount</span>
              <span className="text-danger">−{formatCurrency(purchase.bill_discount_amount)}</span>
            </div>
          )}
        </div>

        {/* Payment breakdown */}
        {(() => {
          const balanceDue = (purchase.net_amount || 0) - (purchase.payment_amount || 0);
          const modeLabel = { cash: 'Cash', upi: 'UPI', cheque: 'Cheque', credit: 'Credit' }[purchase.payment_mode] || 'Cash';
          return (
            <div className="mt-3 pt-3 border-t border-neutral-border/50 flex flex-col gap-1 text-xs">
              <div className="flex justify-between font-semibold text-sm text-neutral-text">
                <span>{t('purchases.grandTotal')}</span>
                <span>{formatCurrency(purchase.net_amount || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-muted">
                  {t('purchases.paymentAmount')} · {modeLabel}
                </span>
                <span className={purchase.payment_amount > 0 ? 'text-success font-medium' : 'text-neutral-muted'}>
                  {formatCurrency(purchase.payment_amount || 0)}
                </span>
              </div>
              <div className="flex justify-between font-semibold">
                <span className={balanceDue > 0 ? 'text-danger' : 'text-neutral-muted'}>
                  Balance Due
                </span>
                <span className={balanceDue > 0 ? 'text-danger' : 'text-neutral-muted'}>
                  {formatCurrency(balanceDue > 0 ? balanceDue : 0)}
                </span>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Actions */}
      <div className="flex gap-2 mb-3">
        <button
          onClick={handleDownloadPDF}
          disabled={isExporting}
          className="flex-1 text-sm font-medium text-neutral-text border border-neutral-border rounded-lg px-3 py-2 text-center disabled:opacity-50"
        >
          {isExporting ? t('common.loading') : '⬇ Download PDF'}
        </button>
        {!purchase.is_return && can(PERMISSIONS.EDIT_PURCHASE) && (
          <button
            onClick={() => navigate(`/purchases/${id}/edit`)}
            className="flex-1 text-sm font-medium text-primary border border-primary rounded-lg px-3 py-2 text-center"
          >
            {t('common.edit')}
          </button>
        )}
        {!purchase.is_return && can(PERMISSIONS.CREATE_PURCHASE) && (
          <button
            onClick={() => navigate(`/purchases/returns?purchaseId=${id}`)}
            className="flex-1 text-sm font-medium text-danger border border-danger rounded-lg px-3 py-2 text-center"
          >
            {t('purchases.returnToDistributor')}
          </button>
        )}
      </div>

      {/* Line Items */}
      <h2 className="text-sm font-semibold text-neutral-text mb-2">
        {t('purchases.lineItems')} ({items.length})
      </h2>

      <div className="flex flex-col gap-2">
        {items.map((item) => (
          <div key={item.id} className="card p-3">
            <div className="flex justify-between items-start mb-1">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-semibold text-neutral-text block truncate">
                  {item.medicine_name || '-'}
                </span>
                {item.generic_name && (
                  <span className="text-xs text-neutral-muted">{item.generic_name}</span>
                )}
              </div>
              <span className="text-sm font-semibold text-neutral-text ml-2">
                {formatCurrency(item.total_amount || 0)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1 text-xs text-neutral-muted">
              <span>Batch: {item.batch_no}</span>
              <span>Qty: {item.qty}{item.free_qty > 0 ? ` + ${item.free_qty}F` : ''}</span>
              <span>MRP: {formatCurrency(item.mrp || 0)}</span>
            </div>
            <div className="grid grid-cols-3 gap-1 text-xs text-neutral-muted">
              <span>Rate: {formatCurrency(item.purchase_rate || 0)}</span>
              <span>Disc: {item.discount_percent || 0}%</span>
              <span>GST: {item.gst_percent || 0}%</span>
            </div>
          </div>
        ))}
      </div>

      {purchase.notes && (
        <div className="card p-3 mt-3">
          <span className="text-xs font-medium text-neutral-muted">Notes:</span>
          <p className="text-sm text-neutral-text mt-0.5">{purchase.notes}</p>
        </div>
      )}
    </div>
  );
}
