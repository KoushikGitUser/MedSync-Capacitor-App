import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useStockAdjustment from '@/hooks/useStockAdjustment';
import useToast from '@/hooks/useToast';
import { ADJUSTMENT_REASONS } from '@/constants/inventory-options';
import MedicineSearchInput from '@/components/purchase/MedicineSearchInput';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import { formatExpiry } from '@/utils/date';

export default function StockAdjustmentPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const {
    selectedMedicine,
    batches,
    selectedBatch,
    newCount,
    reason,
    otherReason,
    isSaving,
    isLoadingBatches,
    currentStock,
    difference,
    canSave,
    selectMedicine,
    selectBatch,
    setNewCount,
    setReason,
    setOtherReason,
    saveAdjustment,
    resetForm,
  } = useStockAdjustment();

  const handleSave = async () => {
    try {
      await saveAdjustment();
      showToast({ message: t('inventory.adjustSuccess'), type: 'success' });
      resetForm();
    } catch (err) {
      if (err.message === 'NO_CHANGE') {
        showToast({ message: t('inventory.noChange'), type: 'warning' });
      } else {
        showToast({ message: t('inventory.adjustError'), type: 'error' });
      }
    }
  };

  return (
    <div className="p-4 pb-8">
      {/* Back button */}
      <button
        onClick={() => navigate('/inventory')}
        className="flex items-center gap-1 text-sm text-primary font-medium mb-3"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        {t('common.back')}
      </button>

      <h1 className="text-xl font-semibold text-neutral-text mb-4">
        {t('inventory.adjust')}
      </h1>

      {/* Step 1: Search Medicine */}
      <div className="mb-4">
        <label className="block text-xs font-medium text-neutral-text mb-1">
          {t('inventory.selectMedicine')}
        </label>
        <MedicineSearchInput
          value={selectedMedicine?.name || ''}
          onSelect={selectMedicine}
        />
      </div>

      {/* Step 2: Batch Selection */}
      {selectedMedicine && (
        <div className="mb-4">
          <label className="block text-xs font-medium text-neutral-text mb-2">
            {t('inventory.selectBatch')}
          </label>

          {isLoadingBatches ? (
            <LoadingSpinner />
          ) : batches.length === 0 ? (
            <p className="text-xs text-neutral-muted">{t('medicines.noResults')}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {batches.map((batch) => (
                <button
                  key={batch.id}
                  onClick={() => selectBatch(batch)}
                  className={`card p-3 text-left border-2 transition-colors ${
                    selectedBatch?.id === batch.id
                      ? 'border-primary'
                      : 'border-transparent'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <span className="text-sm font-medium text-neutral-text">
                        {batch.batch_no}
                      </span>
                      <span className="text-xs text-neutral-muted ml-2">
                        {t('pos.expiryShort')}: {formatExpiry(batch.expiry_date)}
                      </span>
                    </div>
                    <span className={`text-sm font-semibold ${
                      batch.stock_qty <= 0 ? 'text-danger' : 'text-neutral-text'
                    }`}>
                      {batch.stock_qty || 0}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Step 3: Adjustment Form */}
      {selectedBatch && (
        <div className="card p-4">
          <h3 className="text-sm font-semibold text-neutral-text mb-3">
            {selectedMedicine.name} — {selectedBatch.batch_no}
          </h3>

          {/* Current Stock (read-only) */}
          <div className="mb-3">
            <label className="block text-xs font-medium text-neutral-muted mb-1">
              {t('inventory.currentStock')}
            </label>
            <div className="input-field bg-neutral-surface text-sm text-neutral-text cursor-not-allowed">
              {currentStock}
            </div>
          </div>

          {/* New Count */}
          <div className="mb-3">
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('inventory.newCount')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={newCount}
              onChange={(e) => setNewCount(e.target.value)}
              className="input-field text-sm"
            />
          </div>

          {/* Difference */}
          {newCount !== '' && difference !== 0 && (
            <div className="mb-3">
              <label className="block text-xs font-medium text-neutral-muted mb-1">
                {t('inventory.difference')}
              </label>
              <div className={`text-sm font-bold ${
                difference > 0 ? 'text-success' : 'text-danger'
              }`}>
                {difference > 0 ? '+' : ''}{difference}
              </div>
            </div>
          )}

          {/* Reason */}
          <div className="mb-4">
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('inventory.reason')} <span className="text-danger">*</span>
            </label>
            <select
              value={reason}
              onChange={(e) => { setReason(e.target.value); setOtherReason(''); }}
              className="input-field text-sm"
            >
              <option value="">{t('common.select')}</option>
              {ADJUSTMENT_REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(`inventory.reasons.${r}`)}
                </option>
              ))}
            </select>
            {reason === 'other' && (
              <input
                type="text"
                value={otherReason}
                onChange={(e) => setOtherReason(e.target.value)}
                placeholder={t('inventory.otherReasonPlaceholder')}
                className="input-field text-sm mt-2"
                maxLength={120}
              />
            )}
          </div>

          {/* Save Button */}
          <button
            onClick={handleSave}
            disabled={!canSave || isSaving}
            className="w-full bg-primary text-white text-sm font-semibold py-2.5 rounded-lg disabled:opacity-50"
          >
            {isSaving ? t('common.loading') : t('common.save')}
          </button>
        </div>
      )}
    </div>
  );
}
