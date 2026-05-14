import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import supplierService from '@/services/supplier.service';
import { validateRequired, validatePhone, validateGSTIN, validateEmail } from '@/utils/validators';
import { ENTITY_TYPES } from '@/constants/purchase-options';
import { INDIAN_STATES } from '@/constants/indian-states';
import LoadingSpinner from '@/components/common/LoadingSpinner';

const INITIAL_FORM = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  gstin: '',
  drug_license_no: '',
  address: '',
  city: '',
  state: '',
  entity_type: 'distributor',
  opening_balance: '',
  ocr_template: { name: '', batch: '', expiry: '', qty: '', rate: '', mrp: '' },
};

const OCR_ALIAS_FIELDS = [
  { key: 'name',   label: 'Product Name',   placeholder: 'particular, medicine name' },
  { key: 'batch',  label: 'Batch No.',       placeholder: 'b.no, lot no' },
  { key: 'expiry', label: 'Expiry Date',     placeholder: 'exp.date, mfg' },
  { key: 'qty',    label: 'Quantity',        placeholder: 'pack, strips, nos' },
  { key: 'rate',   label: 'Rate / Price',    placeholder: 'net rate, pur rate' },
  { key: 'mrp',    label: 'MRP',             placeholder: 'max retail, retail price' },
];

export default function SupplierFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const isEdit = !!id;
  const returnTo = searchParams.get('returnTo');
  const [form, setForm] = useState(INITIAL_FORM);
  const [showOcrSection, setShowOcrSection] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(isEdit);

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const supplier = await supplierService.getSupplierDetail(id);
        if (supplier) {
          let ocrTemplate = { name: '', batch: '', expiry: '', qty: '', rate: '', mrp: '' };
          if (supplier.ocr_template) {
            try { ocrTemplate = { ...ocrTemplate, ...JSON.parse(supplier.ocr_template) }; } catch { /* ignore */ }
          }
          setForm({
            name: supplier.name || '',
            contact_person: supplier.contact_person || '',
            phone: supplier.phone || '',
            email: supplier.email || '',
            gstin: supplier.gstin || '',
            drug_license_no: supplier.drug_license_no || '',
            address: supplier.address || '',
            city: supplier.city || '',
            state: supplier.state || '',
            entity_type: supplier.entity_type || 'distributor',
            opening_balance: supplier.opening_balance > 0
              ? (supplier.opening_balance / 100).toFixed(2)
              : '',
            ocr_template: ocrTemplate,
          });
          const hasAliases = Object.values(ocrTemplate).some((v) => v);
          if (hasAliases) setShowOcrSection(true);
        }
      } catch (err) {
        console.error('[SupplierFormPage] Load error:', err);
      } finally {
        setIsLoadingData(false);
      }
    })();
  }, [id, isEdit]);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const handleOcrAliasChange = (key, value) => {
    setForm((prev) => ({
      ...prev,
      ocr_template: { ...prev.ocr_template, [key]: value },
    }));
  };

  const validate = () => {
    const newErrors = {};
    const nameResult = validateRequired(form.name, t('suppliers.name'));
    if (!nameResult.valid) newErrors.name = nameResult.error;

    if (form.phone) {
      const phoneResult = validatePhone(form.phone);
      if (!phoneResult.valid) newErrors.phone = phoneResult.error;
    }

    if (form.email) {
      const emailResult = validateEmail(form.email);
      if (!emailResult.valid) newErrors.email = emailResult.error;
    }

    if (form.gstin) {
      const gstinResult = validateGSTIN(form.gstin);
      if (!gstinResult.valid) newErrors.gstin = gstinResult.error;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      if (isEdit) {
        await supplierService.updateSupplier(id, form);
        showToast({ message: t('suppliers.saved'), type: 'success' });
        if (returnTo) navigate(returnTo, { replace: true });
        else navigate('/suppliers', { replace: true });
      } else {
        const created = await supplierService.createSupplier(form);
        showToast({ message: t('suppliers.saved'), type: 'success' });
        if (returnTo) {
          // Pass created supplier back so the calling page can auto-select it
          navigate(returnTo, { replace: true, state: { createdSupplier: { id: created.id, name: created.name, state: created.state || '' } } });
        } else {
          navigate('/suppliers', { replace: true });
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
        {isEdit ? t('common.edit') : t('suppliers.addNew')}
      </h1>

      <form onSubmit={handleSubmit} className="card p-4 flex flex-col gap-3">
        {/* Name */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('suppliers.name')} <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => handleChange('name', e.target.value)}
            className={`input-field text-sm ${errors.name ? 'border-danger' : ''}`}
          />
          {errors.name && <p className="text-danger text-xs mt-0.5">{errors.name}</p>}
        </div>

        {/* Contact Person + Phone */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('suppliers.contactPerson')}
            </label>
            <input
              type="text"
              value={form.contact_person}
              onChange={(e) => handleChange('contact_person', e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('suppliers.phone')}
            </label>
            <input
              type="tel"
              inputMode="numeric"
              value={form.phone}
              onChange={(e) => handleChange('phone', e.target.value)}
              className={`input-field text-sm ${errors.phone ? 'border-danger' : ''}`}
            />
            {errors.phone && <p className="text-danger text-xs mt-0.5">{errors.phone}</p>}
          </div>
        </div>

        {/* Email + Entity Type */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('suppliers.email')}
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => handleChange('email', e.target.value)}
              className={`input-field text-sm ${errors.email ? 'border-danger' : ''}`}
            />
            {errors.email && <p className="text-danger text-xs mt-0.5">{errors.email}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('suppliers.entityType')}
            </label>
            <select
              value={form.entity_type}
              onChange={(e) => handleChange('entity_type', e.target.value)}
              className="input-field text-sm"
            >
              {ENTITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* GSTIN + Drug License */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('suppliers.gstin')}
            </label>
            <input
              type="text"
              value={form.gstin}
              onChange={(e) => handleChange('gstin', e.target.value.toUpperCase())}
              className={`input-field text-sm ${errors.gstin ? 'border-danger' : ''}`}
              maxLength={15}
            />
            {errors.gstin && <p className="text-danger text-xs mt-0.5">{errors.gstin}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('suppliers.drugLicenseNo')}
            </label>
            <input
              type="text"
              value={form.drug_license_no}
              onChange={(e) => handleChange('drug_license_no', e.target.value)}
              className="input-field text-sm"
            />
          </div>
        </div>

        {/* Address */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('suppliers.address')}
          </label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => handleChange('address', e.target.value)}
            className="input-field text-sm"
          />
        </div>

        {/* City + State */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('suppliers.city')}
            </label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => handleChange('city', e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('suppliers.state')}
            </label>
            <select
              value={form.state}
              onChange={(e) => handleChange('state', e.target.value)}
              className="input-field text-sm"
            >
              <option value="">--</option>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Opening Balance */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            Opening Balance (₹ owed before using this app)
          </label>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={form.opening_balance}
            onChange={(e) => handleChange('opening_balance', e.target.value)}
            className="input-field text-sm"
            placeholder="0.00"
          />
          <p className="text-[10px] text-neutral-muted mt-0.5">
            Amount already owed to this supplier before you started using MedSync.
          </p>
        </div>

        {/* Opening Stock (edit mode only) */}
        {isEdit && (
          <div className="rounded-lg border border-neutral-border bg-neutral-surface/40 p-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-neutral-text">Opening Stock</p>
              <p className="text-[10px] text-neutral-muted mt-0.5">
                Enter medicines already in stock from this supplier.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/purchases/new', {
                state: {
                  createdSupplier: {
                    id,
                    name: form.name,
                    state: form.state || '',
                  },
                  openingStock: true,
                }
              })}
              className="shrink-0 text-xs text-primary font-medium border border-primary/40 rounded-lg px-3 py-1.5"
            >
              Add Stock
            </button>
          </div>
        )}

        {/* OCR Invoice Template */}
        <div className="border border-neutral-border rounded-lg overflow-hidden">
          <button
            type="button"
            onClick={() => setShowOcrSection((v) => !v)}
            className="w-full flex items-center justify-between px-3 py-2.5 text-left bg-neutral-bg"
          >
            <span className="text-xs font-semibold text-neutral-text">OCR Invoice Template</span>
            <span className="text-[10px] text-neutral-muted">{showOcrSection ? '▲ hide' : '▼ set keywords'}</span>
          </button>
          {showOcrSection && (
            <div className="px-3 pb-3 pt-2 flex flex-col gap-2">
              <p className="text-[10px] text-neutral-muted">
                Enter alternate column header words printed on this supplier's invoices (comma-separated).
                These are added on top of the default keywords.
              </p>
              {OCR_ALIAS_FIELDS.map(({ key, label, placeholder }) => (
                <div key={key}>
                  <label className="block text-[10px] text-neutral-muted mb-0.5">{label}</label>
                  <input
                    type="text"
                    value={form.ocr_template[key]}
                    onChange={(e) => handleOcrAliasChange(key, e.target.value)}
                    className="input-field text-sm"
                    placeholder={placeholder}
                  />
                </div>
              ))}
            </div>
          )}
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
