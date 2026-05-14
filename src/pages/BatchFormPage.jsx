import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import medicineService from '@/services/medicine.service';
import { medicineStorageAdapter } from '@/services/medicine-storage-adapter';
import CurrencyInput from '@/components/common/CurrencyInput';
import MonthYearPicker from '@/components/common/MonthYearPicker';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import { validateBatchNumber, validateExpiryDate, validatePrice, validateQuantity } from '@/utils/validators';

export default function BatchFormPage() {
  const { t } = useTranslation();
  const { medicineId, batchId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const isEdit = !!batchId;
  const [medicineName, setMedicineName] = useState('');
  const [isLoadingData, setIsLoadingData] = useState(true);

  // Strip/piece context derived from medicine
  const [packSize, setPackSize] = useState(1);
  const [isStrip, setIsStrip] = useState(false);
  const [unitLabel, setUnitLabel] = useState('piece');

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
    (async () => {
      try {
        const med = await medicineStorageAdapter.getMedicineById(medicineId);
        if (med) {
          setMedicineName(med.name);
          const ps = med.pack_size || 1;
          const unitRaw = (med.unit || 'piece').toLowerCase();
          const strip = ps > 1 && unitRaw !== 'piece';
          setPackSize(ps);
          setIsStrip(strip);
          setUnitLabel(strip ? (med.unit || 'strip') : 'piece');

          if (isEdit) {
            const batch = await medicineStorageAdapter.getBatchById(batchId);
            if (batch) {
              setForm({
                batch_no: batch.batch_no || '',
                mfg_date: batch.mfg_date || '',
                expiry_date: batch.expiry_date || '',
                mrp: strip ? (batch.mrp || 0) * ps : (batch.mrp || 0),
                purchase_rate: strip ? (batch.purchase_rate || 0) * ps : (batch.purchase_rate || 0),
                selling_rate: strip ? (batch.selling_rate || 0) * ps : (batch.selling_rate || 0),
                stock_qty: strip ? Math.round((batch.stock_qty || 0) / ps) : (batch.stock_qty || 0),
              });
            }
          }
        }
      } catch (err) {
        console.error('[BatchFormPage] Load error:', err);
      } finally {
        setIsLoadingData(false);
      }
    })();
  }, [medicineId, batchId, isEdit]);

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
        await medicineService.updateBatch(batchId, saveData);
      } else {
        await medicineService.addBatch(medicineId, saveData);
      }
      showToast({ message: t('medicines.batchSaved'), type: 'success' });
      navigate(`/medicines/${medicineId}`, { replace: true });
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingData) {
    return (
      <div className="p-4">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="p-4">
      <button
        onClick={() => navigate(`/medicines/${medicineId}`)}
        className="flex items-center gap-1 text-sm text-primary font-medium mb-3"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        {t('common.back')}
      </button>

      <h1 className="text-lg font-semibold text-neutral-text mb-1">
        {isEdit ? 'Edit Batch' : t('medicines.addBatch')}
      </h1>
      {medicineName && (
        <p className="text-xs text-neutral-muted mb-3">{medicineName}</p>
      )}

      <form onSubmit={handleSubmit} className="card p-4 flex flex-col gap-3">

        {/* Strip context hint */}
        {isStrip && (
          <div className="bg-primary-50 text-primary text-xs px-3 py-2 rounded-lg">
            Pack size: {packSize} tablets per {unitLabel}. Enter prices per {unitLabel} — they will be divided by {packSize} automatically.
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('medicines.batchNo')} <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            value={form.batch_no}
            onChange={(e) => handleChange('batch_no', e.target.value)}
            className={`input-field text-sm ${errors.batch_no ? 'border-danger' : ''}`}
          />
          {errors.batch_no && <p className="text-danger text-xs mt-0.5">{errors.batch_no}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">{t('medicines.mfgDate')}</label>
            <input type="date" value={form.mfg_date} onChange={(e) => handleChange('mfg_date', e.target.value)} className="input-field text-sm" />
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
            {errors.expiry_date && <p className="text-danger text-xs mt-0.5">{errors.expiry_date}</p>}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-neutral-muted uppercase tracking-wide mb-2">
            Pricing {isStrip && <span className="normal-case font-normal">(per {unitLabel})</span>}
          </p>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <CurrencyInput label="MRP" value={form.mrp} onChange={(val) => handleChange('mrp', val)} required />
              {errors.mrp && <p className="text-danger text-xs mt-0.5">{errors.mrp}</p>}
            </div>
            <div>
              <CurrencyInput label="Purchase" value={form.purchase_rate} onChange={(val) => handleChange('purchase_rate', val)} required />
              {errors.purchase_rate && <p className="text-danger text-xs mt-0.5">{errors.purchase_rate}</p>}
            </div>
            <div>
              <CurrencyInput label="Selling" value={form.selling_rate} onChange={(val) => handleChange('selling_rate', val)} required />
              {errors.selling_rate && <p className="text-danger text-xs mt-0.5">{errors.selling_rate}</p>}
            </div>
          </div>
        </div>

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
          {errors.stock_qty && <p className="text-danger text-xs mt-0.5">{errors.stock_qty}</p>}
        </div>

        <div className="flex gap-2 mt-1">
          <button type="button" onClick={() => navigate(`/medicines/${medicineId}`)} className="flex-1 text-sm font-medium text-neutral-muted border border-neutral-border rounded-lg px-3 py-2">
            {t('common.cancel')}
          </button>
          <button type="submit" disabled={isSubmitting} className="btn-primary flex-1 text-sm">
            {isSubmitting ? t('common.loading') : t('common.save')}
          </button>
        </div>
      </form>
    </div>
  );
}
