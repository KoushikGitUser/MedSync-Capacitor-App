import { useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import useBillDetail from '@/hooks/useBillDetail';
import usePermissions from '@/hooks/usePermissions';
import { PERMISSIONS } from '@/constants/permissions';
import { formatCurrency } from '@/utils/money';
import { formatDateTime, formatExpiry } from '@/utils/date';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import PaymentModeBadge from '@/components/pos/PaymentModeBadge';
import SalesReturnPanel from '@/components/pos/SalesReturnPanel';
import thermalPrintService from '@/services/thermal-print.service';
import PrintOptions from '@/components/common/PrintOptions';

export default function BillDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const fromPos = state?.fromPos;
  const { can } = usePermissions();
  const { showToast } = useToast();

  const { sale, items, isLoading } = useBillDetail(id);
  const [showReturn, setShowReturn] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleReprint = () => {
    thermalPrintService.printBill(sale, items).catch((err) => {
      showToast({ message: err?.message || t('pos.printFailed'), type: 'warning' });
    });
  };

  const handleDownloadPDF = async () => {
    setIsExporting(true);
    try {
      const { downloadSalesInvoicePDF } = await import('@/utils/sales-invoice-pdf');
      await downloadSalesInvoicePDF(sale, items);
    } catch (err) {
      console.error('[BillDetailPage] PDF export failed:', err);
      showToast({ message: err?.message || 'PDF failed', type: 'error' });
    } finally {
      setIsExporting(false);
    }
  };

  const handleView = async () => {
    setIsExporting(true);
    try {
      const { viewSalesInvoicePDF } = await import('@/utils/sales-invoice-pdf');
      await viewSalesInvoicePDF(sale, items);
    } catch (err) {
      console.error('[BillDetailPage] PDF view failed:', err);
      showToast({ message: err?.message || 'View failed', type: 'error' });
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

  if (!sale) {
    return (
      <div className="p-4">
        <p className="text-neutral-muted text-sm">{t('common.noData')}</p>
      </div>
    );
  }

  return (
    <div className="p-4 pb-8">
      {/* Back button */}
      <div className="flex items-center gap-2 mb-3">
        <button
          onClick={() => navigate(fromPos ? '/pos' : '/bills')}
          className="flex items-center gap-1 text-sm text-primary font-medium"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          {fromPos ? t('pos.newBill', 'New Bill') : t('common.back')}
        </button>
        {fromPos && (
          <span className="text-xs text-success font-medium bg-success/10 px-2 py-0.5 rounded-full">
            ✓ {t('pos.billSaved', 'Bill Saved')}
          </span>
        )}
      </div>

      {/* Header card */}
      <div className="card p-4 mb-3">
        <div className="flex items-start justify-between mb-2">
          <div>
            <h1 className="text-lg font-semibold text-neutral-text">
              {sale.customer_name || t('pos.walkIn')}
            </h1>
            <p className="text-xs text-neutral-muted">
              {t('pos.invoiceNo')}: {sale.local_invoice_no || sale.invoice_no}
            </p>
            <p className="text-xs text-neutral-muted">
              {formatDateTime(sale.sale_date || sale.created_at)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="text-lg font-semibold text-neutral-text">
              {formatCurrency(sale.net_amount || 0)}
            </span>
            <PaymentModeBadge mode={sale.payment_mode} />
          </div>
        </div>

        {sale.is_return === 1 && (
          <div className="bg-danger/10 text-danger text-xs font-medium px-2 py-1 rounded mt-2">
            {t('pos.salesReturn')} — {t('pos.returnReason')}: {sale.return_reason || '-'}
          </div>
        )}

        {/* Summary */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-3 text-xs">
          <div className="flex justify-between">
            <span className="text-neutral-muted">{t('pos.subtotal')}</span>
            <span>{formatCurrency(sale.subtotal || 0)}</span>
          </div>
          {sale.discount_amount > 0 && (
            <div className="flex justify-between text-success">
              <span>{t('pos.discount')}</span>
              <span>-{formatCurrency(sale.discount_amount)}</span>
            </div>
          )}
          {sale.cgst_amount > 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-muted">{t('pos.cgst')}</span>
              <span>{formatCurrency(sale.cgst_amount)}</span>
            </div>
          )}
          {sale.sgst_amount > 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-muted">{t('pos.sgst')}</span>
              <span>{formatCurrency(sale.sgst_amount)}</span>
            </div>
          )}
          {sale.igst_amount > 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-muted">{t('pos.igst')}</span>
              <span>{formatCurrency(sale.igst_amount)}</span>
            </div>
          )}
          {sale.round_off !== 0 && (
            <div className="flex justify-between">
              <span className="text-neutral-muted">{t('pos.roundOff')}</span>
              <span>{sale.round_off > 0 ? '+' : ''}{formatCurrency(sale.round_off)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold col-span-2 pt-1 border-t border-neutral-border/50">
            <span>{t('pos.netPayable')}</span>
            <span className="text-primary">{formatCurrency(sale.net_amount || 0)}</span>
          </div>
        </div>
      </div>

      {/* Schedule drug info */}
      {(sale.has_schedule_h1 || sale.has_schedule_x) && sale.prescriber_name && (
        <div className="card p-3 mb-3">
          <h3 className="text-xs font-semibold text-neutral-text mb-1.5">
            {t('pos.scheduleDrugTitle')}
          </h3>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div>
              <span className="text-neutral-muted">{t('pos.prescriberName')}:</span>
              <span className="ml-1 text-neutral-text">{sale.prescriber_name}</span>
            </div>
            <div>
              <span className="text-neutral-muted">{t('pos.prescriberRegNo')}:</span>
              <span className="ml-1 text-neutral-text">{sale.prescriber_reg_no || '-'}</span>
            </div>
            {sale.prescriber_address && (
              <div className="col-span-2">
                <span className="text-neutral-muted">{t('pos.prescriberAddress')}:</span>
                <span className="ml-1 text-neutral-text">{sale.prescriber_address}</span>
              </div>
            )}
            <div>
              <span className="text-neutral-muted">{t('pos.patientName')}:</span>
              <span className="ml-1 text-neutral-text">{sale.patient_name || '-'}</span>
            </div>
            {sale.patient_address && (
              <div>
                <span className="text-neutral-muted">{t('pos.patientAddress')}:</span>
                <span className="ml-1 text-neutral-text">{sale.patient_address}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Actions */}
      <PrintOptions
        onThermal={handleReprint}
        onPdf={handleDownloadPDF}
        onView={handleView}
        pdfLoading={isExporting}
        viewLoading={isExporting}
        className="mb-2"
      />
      {!sale.is_return && can(PERMISSIONS.VOID_BILL) && (
        <button
          onClick={() => setShowReturn(true)}
          className="w-full mb-3 text-sm font-medium text-danger border border-danger rounded-lg px-3 py-2 text-center"
        >
          {t('pos.salesReturn')}
        </button>
      )}

      {/* Line Items */}
      <h2 className="text-sm font-semibold text-neutral-text mb-2">
        {t('pos.items')} ({items.length})
      </h2>

      <div className="flex flex-col gap-2">
        {items.map((item) => (
          <div key={item.id} className="card p-3">
            <div className="flex justify-between items-start mb-1">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-medium text-neutral-text block truncate">
                    {item.medicine_name || '-'}
                  </span>
                  {item.schedule_type && item.schedule_type !== 'NONE' && (
                    <span className="text-[9px] font-bold text-white bg-danger px-1 rounded flex-shrink-0">
                      {item.schedule_type}
                    </span>
                  )}
                </div>
              </div>
              <span className="text-sm font-semibold text-neutral-text ml-2">
                {formatCurrency(item.total_amount || 0)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1 text-xs text-neutral-muted">
              <span>{t('pos.batchNo')}: {item.batch_no}</span>
              <span>{t('pos.quantity')}: {item.qty}</span>
              <span>{t('pos.expiryShort')}: {formatExpiry(item.expiry_date)}</span>
            </div>
            <div className="grid grid-cols-3 gap-1 text-xs text-neutral-muted">
              <span>{t('pos.rate')}: {formatCurrency(item.selling_rate || 0)}</span>
              <span>{t('pos.discount')}: {item.discount_percent || 0}%</span>
              <span>GST: {item.gst_percent || 0}%</span>
            </div>
          </div>
        ))}
      </div>

      {sale.notes && (
        <div className="card p-3 mt-3">
          <span className="text-xs font-medium text-neutral-muted">Notes:</span>
          <p className="text-sm text-neutral-text mt-0.5">{sale.notes}</p>
        </div>
      )}

      {/* Sales Return overlay */}
      {showReturn && (
        <SalesReturnPanel
          sale={sale}
          items={items}
          onComplete={() => {
            setShowReturn(false);
            showToast({ message: t('pos.returnCreated'), type: 'success' });
            navigate('/bills');
          }}
          onCancel={() => setShowReturn(false)}
        />
      )}
    </div>
  );
}
