import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { INDIAN_STATES } from '@/constants/indian-states';
import {
  validatePhone,
  validatePassword,
  validateDrugLicense,
  validateGSTIN,
  validatePIN,
  validateRequired,
} from '@/utils/validators';

export default function Step1PharmacyDetails({ data, onChange, onNext }) {
  const { t } = useTranslation();
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const setFieldError = (field, error) => {
    setErrors((prev) => ({ ...prev, [field]: error }));
  };

  const clearFieldError = (field) => {
    setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const handleBlur = (field) => {
    switch (field) {
      case 'pharmacyName': {
        const result = validateRequired(data.pharmacyName, t('onboarding.pharmacyName'));
        setFieldError('pharmacyName', result.error);
        break;
      }
      case 'ownerName': {
        const result = validateRequired(data.ownerName, t('onboarding.ownerName'));
        setFieldError('ownerName', result.error);
        break;
      }
      case 'phone': {
        const result = validatePhone(data.phone);
        setFieldError('phone', result.error);
        break;
      }
      case 'password': {
        const result = validatePassword(data.password);
        setFieldError('password', result.error);
        break;
      }
      case 'confirmPassword': {
        if (data.confirmPassword && data.confirmPassword !== data.password) {
          setFieldError('confirmPassword', t('onboarding.passwordMismatch'));
        } else if (!data.confirmPassword) {
          setFieldError('confirmPassword', 'Required');
        } else {
          clearFieldError('confirmPassword');
        }
        break;
      }
      case 'drugLicenseNo': {
        const result = validateDrugLicense(data.drugLicenseNo);
        setFieldError('drugLicenseNo', result.error);
        break;
      }
      case 'gstin': {
        const result = validateGSTIN(data.gstin);
        setFieldError('gstin', result.error);
        break;
      }
      case 'state': {
        const result = validateRequired(data.state, t('onboarding.state'));
        setFieldError('state', result.error);
        break;
      }
      case 'pincode': {
        const result = validatePIN(data.pincode);
        setFieldError('pincode', result.error);
        break;
      }
      default:
        break;
    }
  };

  const validateAll = () => {
    const newErrors = {};

    const pharmacyResult = validateRequired(data.pharmacyName, t('onboarding.pharmacyName'));
    if (!pharmacyResult.valid) newErrors.pharmacyName = pharmacyResult.error;

    const ownerResult = validateRequired(data.ownerName, t('onboarding.ownerName'));
    if (!ownerResult.valid) newErrors.ownerName = ownerResult.error;

    const phoneResult = validatePhone(data.phone);
    if (!phoneResult.valid) newErrors.phone = phoneResult.error;

    const passwordResult = validatePassword(data.password);
    if (!passwordResult.valid) newErrors.password = passwordResult.error;

    if (!data.confirmPassword) {
      newErrors.confirmPassword = 'Required';
    } else if (data.confirmPassword !== data.password) {
      newErrors.confirmPassword = t('onboarding.passwordMismatch');
    }

    const licenseResult = validateDrugLicense(data.drugLicenseNo);
    if (!licenseResult.valid) newErrors.drugLicenseNo = licenseResult.error;

    const gstinResult = validateGSTIN(data.gstin);
    if (!gstinResult.valid) newErrors.gstin = gstinResult.error;

    const stateResult = validateRequired(data.state, t('onboarding.state'));
    if (!stateResult.valid) newErrors.state = stateResult.error;

    const pincodeResult = validatePIN(data.pincode);
    if (!pincodeResult.valid) newErrors.pincode = pincodeResult.error;

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (validateAll()) onNext();
  };

  const handleStateChange = (e) => {
    const selectedName = e.target.value;
    onChange('state', selectedName);
    const found = INDIAN_STATES.find((s) => s.name === selectedName);
    onChange('stateCode', found ? found.code : '');
    clearFieldError('state');
  };

  const EyeIcon = ({ show }) => (
    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      {show ? (
        <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L3 3m6.878 6.879L21 21" />
      ) : (
        <>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
        </>
      )}
    </svg>
  );

  return (
    <div className="flex flex-col gap-3">
      {/* Pharmacy Name — full width */}
      <div>
        <label className="block text-xs font-medium text-neutral-text mb-1">
          {t('onboarding.pharmacyName')} <span className="text-danger">*</span>
        </label>
        <input
          type="text"
          value={data.pharmacyName || ''}
          onChange={(e) => { onChange('pharmacyName', e.target.value); clearFieldError('pharmacyName'); }}
          onBlur={() => handleBlur('pharmacyName')}
          className={`input-field text-sm ${errors.pharmacyName ? 'border-danger' : ''}`}
        />
        {errors.pharmacyName && <p className="text-danger text-xs mt-0.5">{errors.pharmacyName}</p>}
      </div>

      {/* Owner Name + Phone — side by side */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('onboarding.ownerName')} <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            value={data.ownerName || ''}
            onChange={(e) => { onChange('ownerName', e.target.value); clearFieldError('ownerName'); }}
            onBlur={() => handleBlur('ownerName')}
            className={`input-field text-sm ${errors.ownerName ? 'border-danger' : ''}`}
          />
          {errors.ownerName && <p className="text-danger text-xs mt-0.5">{errors.ownerName}</p>}
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('auth.phone')} <span className="text-danger">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-neutral-muted text-xs">+91</span>
            <input
              type="tel"
              inputMode="numeric"
              value={data.phone || ''}
              onChange={(e) => { onChange('phone', e.target.value.replace(/\D/g, '').slice(0, 10)); clearFieldError('phone'); }}
              onBlur={() => handleBlur('phone')}
              maxLength={10}
              placeholder="9876543210"
              className={`input-field text-sm pl-10 ${errors.phone ? 'border-danger' : ''}`}
            />
          </div>
          {errors.phone && <p className="text-danger text-xs mt-0.5">{errors.phone}</p>}
        </div>
      </div>

      {/* Password + Confirm Password — side by side */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('onboarding.password')} <span className="text-danger">*</span>
          </label>
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={data.password || ''}
              onChange={(e) => { onChange('password', e.target.value); clearFieldError('password'); }}
              onBlur={() => handleBlur('password')}
              placeholder="Min 6 chars"
              className={`input-field text-sm pr-9 ${errors.password ? 'border-danger' : ''}`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-muted"
            >
              <EyeIcon show={showPassword} />
            </button>
          </div>
          {errors.password && <p className="text-danger text-xs mt-0.5">{errors.password}</p>}
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('onboarding.confirmPassword')} <span className="text-danger">*</span>
          </label>
          <div className="relative">
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              value={data.confirmPassword || ''}
              onChange={(e) => { onChange('confirmPassword', e.target.value); clearFieldError('confirmPassword'); }}
              onBlur={() => handleBlur('confirmPassword')}
              placeholder="Re-enter"
              className={`input-field text-sm pr-9 ${errors.confirmPassword ? 'border-danger' : ''}`}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-muted"
            >
              <EyeIcon show={showConfirmPassword} />
            </button>
          </div>
          {errors.confirmPassword && <p className="text-danger text-xs mt-0.5">{errors.confirmPassword}</p>}
        </div>
      </div>

      {/* Drug License + GSTIN — side by side */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('onboarding.drugLicenseNo')} <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            value={data.drugLicenseNo || ''}
            onChange={(e) => { onChange('drugLicenseNo', e.target.value); clearFieldError('drugLicenseNo'); }}
            onBlur={() => handleBlur('drugLicenseNo')}
            className={`input-field text-sm ${errors.drugLicenseNo ? 'border-danger' : ''}`}
          />
          {errors.drugLicenseNo && <p className="text-danger text-xs mt-0.5">{errors.drugLicenseNo}</p>}
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('onboarding.gstin')}
          </label>
          <input
            type="text"
            value={data.gstin || ''}
            onChange={(e) => { onChange('gstin', e.target.value.toUpperCase()); clearFieldError('gstin'); }}
            onBlur={() => handleBlur('gstin')}
            placeholder="27AABCU9603R1ZM"
            className={`input-field text-sm ${errors.gstin ? 'border-danger' : ''}`}
          />
          {errors.gstin && <p className="text-danger text-xs mt-0.5">{errors.gstin}</p>}
        </div>
      </div>

      {/* State + City — side by side */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('onboarding.state')} <span className="text-danger">*</span>
          </label>
          <select
            value={data.state || ''}
            onChange={handleStateChange}
            onBlur={() => handleBlur('state')}
            className={`input-field text-sm ${errors.state ? 'border-danger' : ''}`}
          >
            <option value="">Select state...</option>
            {INDIAN_STATES.map((s) => (
              <option key={s.code} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
          {errors.state && <p className="text-danger text-xs mt-0.5">{errors.state}</p>}
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('onboarding.city')}
          </label>
          <input
            type="text"
            value={data.city || ''}
            onChange={(e) => onChange('city', e.target.value)}
            className="input-field text-sm"
          />
        </div>
      </div>

      {/* Address + Pincode — side by side */}
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-2">
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('onboarding.address')}
          </label>
          <input
            type="text"
            value={data.address || ''}
            onChange={(e) => onChange('address', e.target.value)}
            placeholder="Street, area, locality"
            className="input-field text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('onboarding.pincode')}
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={data.pincode || ''}
            onChange={(e) => { onChange('pincode', e.target.value.replace(/\D/g, '').slice(0, 6)); clearFieldError('pincode'); }}
            onBlur={() => handleBlur('pincode')}
            maxLength={6}
            placeholder="400001"
            className={`input-field text-sm ${errors.pincode ? 'border-danger' : ''}`}
          />
          {errors.pincode && <p className="text-danger text-xs mt-0.5">{errors.pincode}</p>}
        </div>
      </div>

      {/* Business Type */}
      <div>
        <label className="block text-xs font-medium text-neutral-text mb-1">
          {t('onboarding.entityType')} <span className="text-danger">*</span>
        </label>
        <div className="grid grid-cols-3 gap-2">
          {['retailer', 'wholesaler', 'both'].map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onChange('entityType', type)}
              className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                (data.entityType || 'retailer') === type
                  ? 'border-primary bg-primary text-white'
                  : 'border-neutral-border text-neutral-muted bg-white'
              }`}
            >
              {t(`onboarding.entityType_${type}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Next button */}
      <button onClick={handleNext} className="btn-primary w-full mt-1">
        {t('onboarding.next')}
      </button>
    </div>
  );
}
