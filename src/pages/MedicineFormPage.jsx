import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import medicineService from '@/services/medicine.service';
import { medicineStorageAdapter } from '@/services/medicine-storage-adapter';
import { validateMedicineName } from '@/utils/validators';
import { CATEGORIES, UNITS, GST_RATES, SCHEDULE_TYPES } from '@/constants/medicine-options';
import LoadingSpinner from '@/components/common/LoadingSpinner';

const INITIAL_FORM = {
  name: '',
  generic_name: '',
  manufacturer: '',
  composition: '',
  category: 'tablet',
  unit: 'strip',
  pack_size: 10,
  hsn_code: '3004',
  gst_percent: 12,
  schedule_type: 'NONE',
  barcode: '',
};

export default function MedicineFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const isEdit = !!id;
  const prefillName = searchParams.get('name') || '';
  const fromSearch = searchParams.get('from') === 'search';

  const [form, setForm] = useState(() => ({ ...INITIAL_FORM, name: prefillName }));
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(isEdit);

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const med = await medicineStorageAdapter.getMedicineById(id);
        if (med) {
          setForm({
            name: med.name || '',
            generic_name: med.generic_name || '',
            manufacturer: med.manufacturer || '',
            composition: med.composition || '',
            category: med.category || 'tablet',
            unit: med.unit || 'strip',
            pack_size: med.pack_size || 10,
            hsn_code: med.hsn_code || '3004',
            gst_percent: med.gst_percent ?? 12,
            schedule_type: med.schedule_type || 'NONE',
            barcode: med.barcode || '',
          });
        }
      } catch (err) {
        console.error('[MedicineFormPage] Load error:', err);
      } finally {
        setIsLoadingData(false);
      }
    })();
  }, [id, isEdit]);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const validate = () => {
    const newErrors = {};
    const nameResult = validateMedicineName(form.name);
    if (!nameResult.valid) newErrors.name = nameResult.error;
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      if (isEdit) {
        await medicineService.updateMedicine(id, form);
        showToast({ message: t('medicines.saved'), type: 'success' });
        navigate(`/medicines/${id}`, { replace: true });
      } else {
        const created = await medicineService.createMedicine(form);
        showToast({ message: t('medicines.saved'), type: 'success' });
        // If launched from a search input, go back so the user can now find the new medicine
        if (fromSearch) {
          navigate(-1);
        } else {
          navigate(`/medicines/${created.id}`, { replace: true });
        }
      }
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
      <BackButton className="mb-3" />

      <h1 className="text-lg font-semibold text-neutral-text mb-3">
        {isEdit ? t('common.edit') : t('medicines.addNew')}
      </h1>

      <form onSubmit={handleSubmit} className="card p-4 flex flex-col gap-3">
        {/* Name */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('medicines.name')} <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => handleChange('name', e.target.value)}
            className={`input-field text-sm ${errors.name ? 'border-danger' : ''}`}
          />
          {errors.name && <p className="text-danger text-xs mt-0.5">{errors.name}</p>}
        </div>

        {/* Generic Name + Manufacturer */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('medicines.genericName')}
            </label>
            <input
              type="text"
              value={form.generic_name}
              onChange={(e) => handleChange('generic_name', e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('medicines.manufacturer')}
            </label>
            <input
              type="text"
              value={form.manufacturer}
              onChange={(e) => handleChange('manufacturer', e.target.value)}
              className="input-field text-sm"
            />
          </div>
        </div>

        {/* Composition */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('medicines.composition')}
          </label>
          <input
            type="text"
            value={form.composition}
            onChange={(e) => handleChange('composition', e.target.value)}
            className="input-field text-sm"
          />
        </div>

        {/* Category + Unit */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('medicines.category')}
            </label>
            <select
              value={form.category}
              onChange={(e) => handleChange('category', e.target.value)}
              className="input-field text-sm"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.charAt(0).toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('medicines.unit')}
            </label>
            <select
              value={form.unit}
              onChange={(e) => handleChange('unit', e.target.value)}
              className="input-field text-sm"
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u.charAt(0).toUpperCase() + u.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Pack Size + Schedule */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('medicines.packSize')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={form.pack_size}
              onChange={(e) => handleChange('pack_size', parseInt(e.target.value) || 1)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('medicines.schedule')}
            </label>
            <select
              value={form.schedule_type}
              onChange={(e) => handleChange('schedule_type', e.target.value)}
              className="input-field text-sm"
            >
              {SCHEDULE_TYPES.map((s) => (
                <option key={s} value={s}>
                  {s === 'NONE' ? 'None' : `Schedule ${s}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* HSN + GST */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('medicines.hsnCode')}
            </label>
            <input
              type="text"
              value={form.hsn_code}
              onChange={(e) => handleChange('hsn_code', e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('medicines.gstPercent')}
            </label>
            <select
              value={form.gst_percent}
              onChange={(e) => handleChange('gst_percent', parseFloat(e.target.value))}
              className="input-field text-sm"
            >
              {GST_RATES.map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Barcode */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('medicines.barcode')}
          </label>
          <input
            type="text"
            value={form.barcode}
            onChange={(e) => handleChange('barcode', e.target.value)}
            placeholder="e.g. 8901234567890"
            className="input-field text-sm"
          />
        </div>

        {/* Buttons */}
        <div className="flex gap-2 mt-1">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex-1 text-sm font-medium text-neutral-muted border border-neutral-border rounded-lg px-3 py-2"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary flex-1 text-sm"
          >
            {isSubmitting ? t('common.loading') : t('common.save')}
          </button>
        </div>
      </form>
    </div>
  );
}
