import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import usePharmacyStore from '@/stores/pharmacyStore';
import { settingsService } from '@/services/settings.service';
import useToast from '@/hooks/useToast';
import { INDIAN_STATES } from '@/constants/indian-states';
import {
  validateRequired,
  validatePhone,
  validateGSTIN,
  validatePIN,
  validateEmail,
} from '@/utils/validators';

/**
 * Full-screen modal overlay for editing pharmacy info.
 */
export default function PharmacyInfoModal({ onClose }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const updatePharmacy = usePharmacyStore((s) => s.updatePharmacy);

  const [form, setForm] = useState({
    name: '',
    owner_name: '',
    phone: '',
    email: '',
    drug_license_no: '',
    pan: '',
    gstin: '',
    state: '',
    state_code: '',
    city: '',
    address_line1: '',
    pincode: '',
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (pharmacy) {
      setForm({
        name: pharmacy.name || '',
        owner_name: pharmacy.owner_name || '',
        phone: pharmacy.phone || '',
        email: pharmacy.email || '',
        drug_license_no: pharmacy.drug_license_no || '',
        pan: pharmacy.pan || '',
        gstin: pharmacy.gstin || '',
        state: pharmacy.state || '',
        state_code: pharmacy.state_code || '',
        city: pharmacy.city || '',
        address_line1: pharmacy.address_line1 || '',
        pincode: pharmacy.pincode || '',
      });
    }
  }, [pharmacy]);

  function handleChange(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: null }));
  }

  function handleStateChange(stateName) {
    const found = INDIAN_STATES.find((s) => s.name === stateName);
    setForm((f) => ({
      ...f,
      state: stateName,
      state_code: found?.code || '',
    }));
    setErrors((e) => ({ ...e, state: null }));
  }

  function validate() {
    const newErrors = {};
    const nameCheck = validateRequired(form.name, t('settings.pharmacyName'));
    if (!nameCheck.valid) newErrors.name = nameCheck.error;

    const phoneCheck = validatePhone(form.phone);
    if (!phoneCheck.valid) newErrors.phone = phoneCheck.error;

    const emailCheck = validateEmail(form.email);
    if (!emailCheck.valid) newErrors.email = emailCheck.error;

    const gstinCheck = validateGSTIN(form.gstin);
    if (!gstinCheck.valid) newErrors.gstin = gstinCheck.error;

    const pincodeCheck = validatePIN(form.pincode);
    if (!pincodeCheck.valid) newErrors.pincode = pincodeCheck.error;

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;
    if (!pharmacy?.id) return;

    setIsSubmitting(true);
    try {
      const updated = await settingsService.updatePharmacyInfo(pharmacy.id, form);
      updatePharmacy(updated || form);
      showToast({ message: t('settings.pharmacySaved'), type: 'success' });
      onClose();
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[200] bg-white flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b border-neutral-border flex-shrink-0">
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"
        >
          <svg className="w-5 h-5 text-neutral-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h2 className="text-base font-semibold text-neutral-text">{t('settings.editPharmacyInfo')}</h2>
      </div>

      {/* Form body */}
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Pharmacy Name */}
        <div>
          <label className="text-xs font-medium text-neutral-text mb-1 block">
            {t('settings.pharmacyName')} <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => handleChange('name', e.target.value)}
            className={`input-field text-sm w-full ${errors.name ? 'border-danger' : ''}`}
          />
          {errors.name && <p className="text-danger text-xs mt-0.5">{errors.name}</p>}
        </div>

        {/* Owner Name + Phone */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-neutral-text mb-1 block">
              {t('settings.ownerName')}
            </label>
            <input
              type="text"
              value={form.owner_name}
              onChange={(e) => handleChange('owner_name', e.target.value)}
              className="input-field text-sm w-full"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-neutral-text mb-1 block">
              {t('settings.phone')} <span className="text-danger">*</span>
            </label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => handleChange('phone', e.target.value)}
              className={`input-field text-sm w-full ${errors.phone ? 'border-danger' : ''}`}
            />
            {errors.phone && <p className="text-danger text-xs mt-0.5">{errors.phone}</p>}
          </div>
        </div>

        {/* Email */}
        <div>
          <label className="text-xs font-medium text-neutral-text mb-1 block">
            {t('settings.email')}
          </label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => handleChange('email', e.target.value)}
            className={`input-field text-sm w-full ${errors.email ? 'border-danger' : ''}`}
          />
          {errors.email && <p className="text-danger text-xs mt-0.5">{errors.email}</p>}
        </div>

        {/* Drug License + PAN */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-neutral-text mb-1 block">
              {t('settings.drugLicenseNo')}
            </label>
            <input
              type="text"
              value={form.drug_license_no}
              onChange={(e) => handleChange('drug_license_no', e.target.value)}
              className="input-field text-sm w-full"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-neutral-text mb-1 block">PAN</label>
            <input
              type="text"
              value={form.pan}
              onChange={(e) => handleChange('pan', e.target.value.toUpperCase())}
              className="input-field text-sm w-full"
              maxLength={10}
              placeholder="e.g. ABCDE1234F"
            />
          </div>
        </div>

        {/* GSTIN */}
        <div>
          <label className="text-xs font-medium text-neutral-text mb-1 block">
            {t('settings.gstin')}
          </label>
          <input
            type="text"
            value={form.gstin}
            onChange={(e) => handleChange('gstin', e.target.value.toUpperCase())}
            className={`input-field text-sm w-full ${errors.gstin ? 'border-danger' : ''}`}
            maxLength={15}
          />
          {errors.gstin && <p className="text-danger text-xs mt-0.5">{errors.gstin}</p>}
        </div>

        {/* State + City */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-neutral-text mb-1 block">
              {t('settings.state')}
            </label>
            <select
              value={form.state}
              onChange={(e) => handleStateChange(e.target.value)}
              className="input-field text-sm w-full"
            >
              <option value="">{t('common.select')}</option>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-neutral-text mb-1 block">
              {t('settings.city')}
            </label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => handleChange('city', e.target.value)}
              className="input-field text-sm w-full"
            />
          </div>
        </div>

        {/* Address */}
        <div>
          <label className="text-xs font-medium text-neutral-text mb-1 block">
            {t('settings.address')}
          </label>
          <input
            type="text"
            value={form.address_line1}
            onChange={(e) => handleChange('address_line1', e.target.value)}
            className="input-field text-sm w-full"
          />
        </div>

        {/* Pincode */}
        <div className="w-1/2">
          <label className="text-xs font-medium text-neutral-text mb-1 block">
            {t('settings.pincode')}
          </label>
          <input
            type="text"
            value={form.pincode}
            onChange={(e) => handleChange('pincode', e.target.value)}
            className={`input-field text-sm w-full ${errors.pincode ? 'border-danger' : ''}`}
            maxLength={6}
          />
          {errors.pincode && <p className="text-danger text-xs mt-0.5">{errors.pincode}</p>}
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2 pb-safe-bottom">
          <button type="button" onClick={onClose} className="btn-outline flex-1 text-sm">
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary flex-1 text-sm disabled:opacity-50"
          >
            {isSubmitting ? t('common.loading') : t('common.save')}
          </button>
        </div>
      </form>
    </div>
  );
}
