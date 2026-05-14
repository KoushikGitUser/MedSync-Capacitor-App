import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import usePosBilling from '@/hooks/usePosBilling';
import usePermissions from '@/hooks/usePermissions';
import usePharmacyStore from '@/stores/pharmacyStore';
import { PERMISSIONS } from '@/constants/permissions';
import { EXPIRY_CONFIRM_DAYS } from '@/constants/sales-options';
import PosMedicineSearch from '@/components/pos/PosMedicineSearch';
import PosLineItemList from '@/components/pos/PosLineItemList';
import PosSummaryFooter from '@/components/pos/PosSummaryFooter';
import CustomerSearchDropdown from '@/components/pos/CustomerSearchDropdown';
import ScheduleDrugModal from '@/components/pos/ScheduleDrugModal';
import ConfirmDialog from '@/components/common/ConfirmDialog';

export default function PosPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { can } = usePermissions();
  const { showToast } = useToast();
  const ocrAppliedRef = useRef(false);

  const {
    items,
    customerName,
    customerCreditLimit,
    isCreditLimitExceeded,
    paymentMode,
    isSaving,
    prescriberName,
    prescriberAddress,
    prescriberRegNo,
    patientName,
    patientAddress,
    subtotal,
    totalDiscount,
    billDiscountPercent,
    billDiscountAmount,
    totalCGST,
    totalSGST,
    totalIGST,
    roundOff,
    netPayable,
    itemCount,
    hasScheduleDrugs,
    addMedicineByFIFO,
    removeItem,
    updateItemQty,
    updateItemDiscount,
    updateItemBatch,
    setBillDiscountPercent,
    setPaymentMode,
    setCustomer,
    setPrescriberInfo,
    saveBill,
  } = usePosBilling();

  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const pharmacyState = pharmacy?.state || '';

  // Consume OCR items from prescription scan
  useEffect(() => {
    const ocrState = location.state;
    if (ocrState?.fromOcr && ocrState?.ocrItems && !ocrAppliedRef.current) {
      ocrAppliedRef.current = true;
      // Clear state to prevent re-applying on back-navigation
      navigate(location.pathname, { replace: true, state: null });

      let addedCount = 0;
      (async () => {
        for (const item of ocrState.ocrItems) {
          try {
            await addMedicineByFIFO({ id: item.medicineId, name: item.medicineName });
            addedCount++;
          } catch {
            // outOfStock or expired — skip silently, individual errors handled below
          }
        }
        if (addedCount > 0) {
          showToast({ message: t('pos.ocrAddedItems', { count: addedCount }), type: 'success' });
        } else {
          showToast({ message: t('pos.ocrNoItemsAdded'), type: 'info' });
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [expiryConfirm, setExpiryConfirm] = useState(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showCustomerSearch, setShowCustomerSearch] = useState(false);

  const handleAddMedicine = async (medicine) => {
    try {
      const result = await addMedicineByFIFO(medicine);

      if (result.expiryWarning && result.days <= EXPIRY_CONFIRM_DAYS) {
        setExpiryConfirm({
          medicineName: medicine.name,
          days: result.days,
        });
      }
    } catch (err) {
      if (err.message === 'outOfStock') {
        showToast({ message: t('pos.outOfStock'), type: 'error' });
      } else if (err.message === 'expired') {
        showToast({ message: t('pos.expired'), type: 'error' });
      } else {
        showToast({ message: err.message, type: 'error' });
      }
    }
  };

  const handleSave = async () => {
    if (itemCount === 0) return;

    // Check for schedule drugs needing prescriber info
    if (hasScheduleDrugs && !prescriberName) {
      setShowScheduleModal(true);
      return;
    }

    await performSave();
  };

  const performSave = async () => {
    try {
      const result = await saveBill();
      // Navigate to bill detail — print options there are user-gesture-triggered (works in Capacitor)
      navigate(`/bills/${result.sale.id}`, { state: { fromPos: true } });
    } catch (err) {
      console.error('[PosPage] Save error:', err);
      showToast({ message: err.message || 'Save failed', type: 'error' });
    }
  };

  const handleScheduleConfirm = (info) => {
    setPrescriberInfo(info);
    setShowScheduleModal(false);
    performSave();
  };

  const handleCustomerSelect = (name, id, creditLimit = 0) => {
    setCustomer(name || '', id || null, creditLimit);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Top bar: Customer + Search */}
      <div className="bg-white border-b border-neutral-border px-4 py-3 flex flex-col gap-2.5">
        {/* Customer row — collapsed by default for walk-in cash transactions */}
        {customerName ? (
          <div className="flex items-center justify-between text-sm">
            <span className="text-neutral-text font-medium">
              {'\u{1F464}'} {customerName}
            </span>
            <button
              type="button"
              className="text-neutral-muted hover:text-error text-xs"
              onClick={() => {
                handleCustomerSelect('', null, 0);
                setShowCustomerSearch(false);
              }}
            >
              {t('common.remove')}
            </button>
          </div>
        ) : showCustomerSearch ? (
          <div className="flex flex-col gap-1">
            <CustomerSearchDropdown
              value={customerName}
              onSelect={(name, id, creditLimit) => {
                handleCustomerSelect(name, id, creditLimit);
                setShowCustomerSearch(false);
              }}
            />
            <button
              type="button"
              className="self-start text-xs text-neutral-muted hover:text-neutral-text"
              onClick={() => setShowCustomerSearch(false)}
            >
              {'\u2715'} {t('common.cancel')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="flex items-center gap-1.5 text-sm text-neutral-muted hover:text-neutral-text transition-colors"
            onClick={() => setShowCustomerSearch(true)}
          >
            <span>{t('pos.walkInCustomer', 'Walk-in customer')}</span>
            <span className="text-neutral-border">&middot;</span>
            <span className="text-primary text-xs font-medium">{t('pos.addCustomer', 'Add \u203A')}</span>
          </button>
        )}
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <PosMedicineSearch onAddMedicine={handleAddMedicine} />
          </div>
          <button
            type="button"
            onClick={() => navigate('/pos/ocr-scan')}
            className="flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-lg border border-neutral-border text-neutral-muted"
            aria-label={t('pos.scanPrescription')}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Scrollable line items */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        <PosLineItemList
          items={items}
          pharmacyState={pharmacyState}
          onUpdateQty={updateItemQty}
          onUpdateDiscount={updateItemDiscount}
          onUpdateBatch={updateItemBatch}
          onRemove={removeItem}
          canApplyDiscount={can(PERMISSIONS.APPLY_DISCOUNT)}
        />
      </div>

      {/* Credit limit warning */}
      {isCreditLimitExceeded && (
        <div className="mx-4 mb-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-700 font-medium">
          {t('pos.creditLimitExceeded', { limit: (customerCreditLimit / 100).toFixed(2) })}
        </div>
      )}

      {/* Sticky footer */}
      <PosSummaryFooter
        subtotal={subtotal}
        totalDiscount={totalDiscount}
        billDiscountPercent={billDiscountPercent}
        billDiscountAmount={billDiscountAmount}
        onBillDiscountChange={setBillDiscountPercent}
        totalCGST={totalCGST}
        totalSGST={totalSGST}
        totalIGST={totalIGST}
        roundOff={roundOff}
        netPayable={netPayable}
        itemCount={itemCount}
        paymentMode={paymentMode}
        onPaymentModeChange={setPaymentMode}
        onSave={handleSave}
        isSaving={isSaving}
        disabled={itemCount === 0}
      />

      {/* Expiry confirmation dialog */}
      <ConfirmDialog
        isOpen={!!expiryConfirm}
        title={t('pos.expiringSoon')}
        message={
          expiryConfirm
            ? t('pos.confirmExpiry', {
                name: expiryConfirm.medicineName,
                days: expiryConfirm.days,
              })
            : ''
        }
        confirmLabel={t('common.confirm')}
        onConfirm={() => setExpiryConfirm(null)}
        onCancel={() => {
          // Remove the last added item if user cancels
          if (items.length > 0) {
            removeItem(items[items.length - 1].lineId);
          }
          setExpiryConfirm(null);
        }}
        variant="default"
      />

      {/* Schedule drug modal */}
      <ScheduleDrugModal
        isOpen={showScheduleModal}
        initialInfo={{
          prescriberName,
          prescriberAddress,
          prescriberRegNo,
          patientName,
          patientAddress,
        }}
        onConfirm={handleScheduleConfirm}
        onCancel={() => setShowScheduleModal(false)}
      />
    </div>
  );
}
