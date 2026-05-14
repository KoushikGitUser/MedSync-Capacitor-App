import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import medicineService from '@/services/medicine.service';
import CurrencyInput from '@/components/common/CurrencyInput';
import MonthYearPicker from '@/components/common/MonthYearPicker';
import { validateBatchNumber, validateExpiryDate, validatePrice, validateQuantity } from '@/utils/validators';

/**
 * Batch form modal.
 *
 * When the medicine is sold in strips (unit='strip', pack_size>1) all prices are
 * entered and displayed PER STRIP (matching the printed MRP sticker). On save they
 * are divided by pack_size so the DB always stores per-piece paise — the same
 * convention used by the purchase form.
 *
 * Qty in CREATE mode is entered in strips and multiplied by pack_size on save.
 */
export default function BatchFormModal({ isOpen, onClose, medicineId, medicineName, medicine, batch, onSaved }) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const isEdit = !!batch;

  // Derive strip/piece context from the medicine prop
  const packSize = medicine?.pack_size || 1;
  const unitRaw = (medicine?.unit || 'piece').toLowerCase();
  const isStrip = packSize > 1 && unitRaw !== 'piece';
  const unitLabel = isStrip ? (medicine.unit || 'strip') : 'piece';

  // Form holds display values:
  //   - prices in paise PER STRIP (if isStrip) or PER PIECE
  //   - qty in STRIPS (if isStrip) or PIECES
  const [form, setForm] = useState({
    batch_no: '',
    mfg_date: '',
    expiry_date: '',
    mrp: 0,
    purchase_rate: 0,
    selling_rate: 0,
    stock_qty: 0,
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (batch) {
      // Edit: convert stored per-piece paise → per-strip paise for display
      setForm({
        batch_no: batch.batch_no || '',
        mfg_date: batch.mfg_date || '',
        expiry_date: batch.expiry_date || '',
        mrp: isStrip ? (batch.mrp || 0) * packSize : (batch.mrp || 0),
        purchase_rate: isStrip ? (batch.purchase_rate || 0) * packSize : (batch.purchase_rate || 0),
        selling_rate: isStrip ? (batch.selling_rate || 0) * packSize : (batch.selling_rate || 0),
        // Show current stock in strips so the user can verify / correct wrong data
        stock_qty: isStrip ? Math.round((batch.stock_qty || 0) / packSize) : (batch.stock_qty || 0),
      });
    } else {
      setForm({ batch_no: '', mfg_date: '', expiry_date: '', mrp: 0, purchase_rate: 0, selling_rate: 0, stock_qty: 0 });
    }
    setErrors({});
  }, [batch, isOpen, isStrip, packSize]);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const validate = () => {
    const newErrors = {};
    const batchResult = validateBatchNumber(form.batch_no);
    if (!batchResult.valid) newErrors.batch_no = batchResult.error;

    const expiryResult = validateExpiryDate(form.expiry_date);
    if (!expiryResult.valid) newErrors.expiry_date = expiryResult.error;

    const mrpResult = validatePrice(form.mrp, t('medicines.mrp'));
    if (!mrpResult.valid) newErrors.mrp = mrpResult.error;

    const purchaseResult = validatePrice(form.purchase_rate, t('medicines.purchaseRate'));
    if (!purchaseResult.valid) newErrors.purchase_rate = purchaseResult.error;

    const sellingResult = validatePrice(form.selling_rate, t('medicines.sellingRate'));
    if (!sellingResult.valid) newErrors.selling_rate = sellingResult.error;
    else if (form.mrp > 0 && form.selling_rate > form.mrp) {
      newErrors.selling_rate = `Selling rate cannot exceed MRP (per ${unitLabel})`;
    }

    const qtyResult = validateQuantity(form.stock_qty);
    if (!qtyResult.valid) newErrors.stock_qty = qtyResult.error;

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    // Convert display values back to per-piece paise for storage
    const saveData = {
      ...form,
      mrp: isStrip ? Math.round(form.mrp / packSize) : form.mrp,
      purchase_rate: isStrip ? Math.round(form.purchase_rate / packSize) : form.purchase_rate,
      selling_rate: isStrip ? Math.round(form.selling_rate / packSize) : form.selling_rate,
      stock_qty: isStrip ? form.stock_qty * packSize : form.stock_qty,
    };

    setIsSubmitting(true);
    try {
      if (isEdit) {
        await medicineService.updateBatch(batch.id, saveData);
      } else {
        await medicineService.addBatch(medicineId, saveData);
      }
      showToast({ message: t('medicines.batchSaved'), type: 'success' });
      onSaved();
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4" onClick={onClose}>
      <div
        className="bg-white w-full max-w-lg rounded-2xl flex flex-col shadow-xl"
        style={{ maxHeight: '90dvh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-4 pt-4 pb-3 flex-shrink-0 border-b border-neutral-border">
          <div>
            <h2 className="text-base font-semibold text-neutral-text">
              {isEdit ? t('medicines.editBatch') : t('medicines.addBatch')}
            </h2>
            {medicineName && (
              <p className="text-xs text-neutral-muted mt-0.5">{medicineName}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-muted hover:bg-neutral-100 -mt-0.5 -mr-1"
            aria-label={t('common.cancel')}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Scrollable form body */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">

            {/* Strip context hint */}
            {isStrip && (
              <div className="bg-primary-50 text-primary text-xs px-3 py-2 rounded-lg">
                Pack size: {packSize} tablets per {unitLabel}. Enter prices per {unitLabel} — they will be divided by {packSize} automatically.
              </div>
            )}

            {/* Batch No */}
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">
                {t('medicines.batchNo')} <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                value={form.batch_no}
                onChange={(e) => handleChange('batch_no', e.target.value)}
                placeholder="e.g. BN-2025-001"
                className={`input-field text-sm ${errors.batch_no ? 'border-danger' : ''}`}
              />
              {errors.batch_no && <p className="text-danger text-xs mt-1">{errors.batch_no}</p>}
            </div>

            {/* Mfg Date + Expiry Date */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-text mb-1">
                  {t('medicines.mfgDate')}
                </label>
                <input
                  type="date"
                  value={form.mfg_date}
                  onChange={(e) => handleChange('mfg_date', e.target.value)}
                  className="input-field text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-text mb-1">
                  {t('medicines.expiryDate')} <span className="text-danger">*</span>
                </label>
                <MonthYearPicker
                  value={form.expiry_date}
                  onChange={(val) => handleChange('expiry_date', val)}
                  className={errors.expiry_date ? 'ring-1 ring-danger rounded-lg' : ''}
                />
                {errors.expiry_date && <p className="text-danger text-xs mt-1">{errors.expiry_date}</p>}
              </div>
            </div>

            {/* Prices */}
            <div>
              <p className="text-xs font-semibold text-neutral-muted uppercase tracking-wide mb-2">
                Pricing {isStrip && <span className="normal-case font-normal">(per {unitLabel})</span>}
              </p>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <CurrencyInput
                    label={`MRP`}
                    value={form.mrp}
                    onChange={(val) => handleChange('mrp', val)}
                    required
                  />
                  {errors.mrp && <p className="text-danger text-xs mt-1">{errors.mrp}</p>}
                </div>
                <div>
                  <CurrencyInput
                    label={`Purchase`}
                    value={form.purchase_rate}
                    onChange={(val) => handleChange('purchase_rate', val)}
                    required
                  />
                  {errors.purchase_rate && <p className="text-danger text-xs mt-1">{errors.purchase_rate}</p>}
                </div>
                <div>
                  <CurrencyInput
                    label={`Selling`}
                    value={form.selling_rate}
                    onChange={(val) => handleChange('selling_rate', val)}
                    required
                  />
                  {errors.selling_rate && <p className="text-danger text-xs mt-1">{errors.selling_rate}</p>}
                </div>
              </div>
            </div>

            {/* Qty */}
            <div className="w-1/2">
              <label className="block text-xs font-medium text-neutral-text mb-1">
                {isEdit ? 'Stock Qty' : t('medicines.openingStock')}
                {isStrip && <span className="text-neutral-muted font-normal"> ({unitLabel}s)</span>}
                <span className="text-danger"> *</span>
              </label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={form.stock_qty}
                onChange={(e) => handleChange('stock_qty', parseInt(e.target.value) || 0)}
                className={`input-field text-sm ${errors.stock_qty ? 'border-danger' : ''}`}
              />
              {isStrip && (
                <p className="text-xs text-neutral-muted mt-0.5">
                  = {form.stock_qty * packSize} tablets stored
                </p>
              )}
              {errors.stock_qty && <p className="text-danger text-xs mt-1">{errors.stock_qty}</p>}
            </div>

          </div>

          {/* Sticky action bar */}
          <div className="flex gap-3 px-4 pt-3 pb-4 border-t border-neutral-border flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 text-sm font-medium text-neutral-muted border border-neutral-border rounded-xl py-3"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 btn-primary text-sm py-3 rounded-xl disabled:opacity-60"
            >
              {isSubmitting ? t('common.loading') : t('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
