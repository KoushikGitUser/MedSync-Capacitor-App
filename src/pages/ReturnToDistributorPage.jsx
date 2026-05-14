import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import purchaseService from '@/services/purchase.service';
import { RETURN_REASONS } from '@/constants/purchase-options';
import { formatCurrency } from '@/utils/money';
import { calculateLineItem } from '@/utils/gst-calculator';
import usePharmacyStore from '@/stores/pharmacyStore';
import LoadingSpinner from '@/components/common/LoadingSpinner';

export default function ReturnToDistributorPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const pharmacy = usePharmacyStore((s) => s.pharmacy);

  const purchaseId = searchParams.get('purchaseId');

  const [purchase, setPurchase] = useState(null);
  const [originalItems, setOriginalItems] = useState([]);
  const [returnQtys, setReturnQtys] = useState({});
  const [reason, setReason] = useState('expired');
  const [isLoading, setIsLoading] = useState(!!purchaseId);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!purchaseId) return;
    (async () => {
      try {
        const detail = await purchaseService.getPurchaseDetail(purchaseId);
        if (detail) {
          setPurchase(detail.purchase);
          setOriginalItems(detail.items);
          const qtys = {};
          detail.items.forEach((item) => { qtys[item.id] = 0; });
          setReturnQtys(qtys);
        }
      } catch (err) {
        console.error('[ReturnToDistributorPage] Load error:', err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [purchaseId]);

  const handleQtyChange = (itemId, qty) => {
    setReturnQtys((prev) => ({ ...prev, [itemId]: Math.max(0, parseInt(qty) || 0) }));
  };

  const selectedItems = originalItems.filter((item) => (returnQtys[item.id] || 0) > 0);
  const totalReturnAmount = selectedItems.reduce((sum, item) => {
    const qty = returnQtys[item.id] || 0;
    const calc = calculateLineItem(
      item.purchase_rate,
      qty,
      item.discount_percent || 0,
      item.gst_percent || 0,
      pharmacy?.state || '',
      purchase?.supplier_state || ''
    );
    return sum + calc.totalAmount;
  }, 0);

  const handleSave = async () => {
    if (selectedItems.length === 0) {
      showToast({ message: t('purchases.returnItems'), type: 'error' });
      return;
    }

    setIsSaving(true);
    try {
      const returnLineItems = selectedItems.map((item) => {
        const qty = returnQtys[item.id];
        const calc = calculateLineItem(
          item.purchase_rate,
          qty,
          item.discount_percent || 0,
          item.gst_percent || 0,
          pharmacy?.state || '',
          purchase?.supplier_state || ''
        );
        return {
          medicine_id: item.medicine_id,
          batch_id: item.batch_id,
          batch_no: item.batch_no,
          expiry_date: item.expiry_date,
          mfg_date: item.mfg_date,
          return_qty: qty,
          mrp: item.mrp,
          purchase_rate: item.purchase_rate,
          discount_percent: item.discount_percent,
          gst_percent: item.gst_percent,
          cgst_amount: calc.cgst,
          sgst_amount: calc.sgst,
          igst_amount: calc.igst,
          total_amount: calc.totalAmount,
          current_stock: item.qty,
        };
      });

      await purchaseService.createPurchaseReturn(purchaseId, returnLineItems, reason);
      showToast({ message: t('purchases.saved'), type: 'success' });
      navigate('/purchases', { replace: true });
    } catch (err) {
      console.error('[ReturnToDistributorPage] Save error:', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-4">
        <LoadingSpinner />
      </div>
    );
  }

  if (!purchaseId) {
    return (
      <div className="p-4">
        <BackButton className="mb-3" />
        <h1 className="text-lg font-semibold text-neutral-text mb-3">
          {t('purchases.returnToDistributor')}
        </h1>
        <div className="card p-6 text-center text-neutral-muted text-sm">
          <p>To create a return, go to a purchase detail page and click "Return to Distributor".</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 pb-8">
      <BackButton className="mb-3" />

      <h1 className="text-lg font-semibold text-neutral-text mb-1">
        {t('purchases.returnToDistributor')}
      </h1>
      <p className="text-xs text-neutral-muted mb-4">
        {purchase?.supplier_name} — {purchase?.invoice_no}
      </p>

      {/* Return reason */}
      <div className="mb-4">
        <label className="block text-xs font-medium text-neutral-text mb-1">
          {t('purchases.returnReason')} <span className="text-danger">*</span>
        </label>
        <select
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="input-field text-sm"
        >
          {RETURN_REASONS.map((r) => (
            <option key={r} value={r}>
              {t(`purchases.reasons.${r}`)}
            </option>
          ))}
        </select>
      </div>

      {/* Items */}
      <h2 className="text-sm font-semibold text-neutral-text mb-2">
        {t('purchases.returnItems')}
      </h2>

      <div className="flex flex-col gap-2 mb-4">
        {originalItems.map((item) => (
          <div key={item.id} className="card p-3">
            <div className="flex justify-between items-start mb-1">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-medium text-neutral-text block truncate">
                  {item.medicine_name || '-'}
                </span>
                <span className="text-xs text-neutral-muted">
                  Batch: {item.batch_no} | Purchased: {item.qty}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 mt-2">
              <label className="text-xs text-neutral-muted whitespace-nowrap">
                {t('purchases.returnQty')}:
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={item.qty}
                value={returnQtys[item.id] || ''}
                onChange={(e) => handleQtyChange(item.id, e.target.value)}
                className="input-field text-sm w-20"
              />
              <span className="text-xs text-neutral-muted">
                Rate: {formatCurrency(item.purchase_rate || 0)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Summary */}
      <div className="card p-3 mb-4">
        <div className="flex justify-between text-sm">
          <span className="text-neutral-muted">Items to return:</span>
          <span className="font-medium">{selectedItems.length}</span>
        </div>
        <div className="flex justify-between text-sm mt-1">
          <span className="text-neutral-muted">Return amount:</span>
          <span className="font-semibold text-danger">{formatCurrency(totalReturnAmount)}</span>
        </div>
      </div>

      <button
        onClick={handleSave}
        disabled={isSaving || selectedItems.length === 0}
        className="btn-primary w-full text-sm font-semibold py-2.5 disabled:opacity-50"
      >
        {isSaving ? t('common.loading') : t('purchases.createReturn')}
      </button>
    </div>
  );
}
