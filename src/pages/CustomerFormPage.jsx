import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import salesService from '@/services/sales.service';
import useToast from '@/hooks/useToast';
import LoadingSpinner from '@/components/common/LoadingSpinner';

const INITIAL_FORM = {
  name: '',
  phone: '',
  address: '',
  credit_limit: 0,
};

export default function CustomerFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const isEdit = !!id;
  const [form, setForm] = useState(INITIAL_FORM);
  const [isLoading, setIsLoading] = useState(isEdit);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const c = await salesService.getCustomerById(id);
        if (c) {
          setForm({
            name: c.name || '',
            phone: c.phone || '',
            address: c.address || '',
            credit_limit: c.credit_limit || 0,
          });
        }
      } catch (err) {
        console.error('[CustomerFormPage] Load error:', err);
        showToast({ message: t('toast.loadFailed'), type: 'error' });
      } finally {
        setIsLoading(false);
      }
    })();
  }, [id, isEdit]);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const validate = () => {
    const newErrors = {};
    if (!form.name.trim()) newErrors.name = t('common.required');
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleDelete = async () => {
    if (!window.confirm(t('customers.deleteConfirm'))) return;
    setIsSubmitting(true);
    try {
      await salesService.deleteCustomer(id);
      showToast({ message: t('customers.deleted'), type: 'success' });
      navigate('/customers');
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSubmitting(true);
    try {
      if (isEdit) {
        await salesService.updateCustomer(id, form);
        showToast({ message: t('customers.saved'), type: 'success' });
        navigate('/customers');
      } else {
        await salesService.createCustomer(form);
        showToast({ message: t('customers.saved'), type: 'success' });
        navigate('/customers');
      }
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <div className="p-4"><LoadingSpinner /></div>;
  }

  return (
    <div className="p-4">
      <BackButton className="mb-3" />

      <h1 className="text-lg font-semibold text-neutral-text mb-3">
        {isEdit ? t('customers.edit') : t('customers.add')}
      </h1>

      <form onSubmit={handleSubmit} className="card p-4 flex flex-col gap-3">
        {/* Name */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('customers.name')} <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => handleChange('name', e.target.value)}
            className={`input-field text-sm ${errors.name ? 'border-danger' : ''}`}
          />
          {errors.name && <p className="text-danger text-xs mt-0.5">{errors.name}</p>}
        </div>

        {/* Phone */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('customers.phone')}
          </label>
          <input
            type="tel"
            inputMode="numeric"
            value={form.phone}
            onChange={(e) => handleChange('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="9876543210"
            className="input-field text-sm"
          />
        </div>

        {/* Address */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('customers.address')}
          </label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => handleChange('address', e.target.value)}
            placeholder={t('customers.addressPlaceholder')}
            className="input-field text-sm"
          />
        </div>

        {/* Credit Limit */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('customers.creditLimit')}
          </label>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={form.credit_limit}
            onChange={(e) => handleChange('credit_limit', parseInt(e.target.value) || 0)}
            className="input-field text-sm"
          />
          <p className="text-xs text-neutral-muted mt-0.5">{t('customers.creditLimitHint')}</p>
        </div>

        <div className="flex gap-2 mt-1">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex-1 px-4 py-2 border border-neutral-border rounded-lg text-sm text-neutral-text"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary flex-1 text-sm disabled:opacity-50"
          >
            {isSubmitting ? t('common.saving') : t('common.save')}
          </button>
        </div>

        {isEdit && (
          <button
            type="button"
            onClick={handleDelete}
            disabled={isSubmitting}
            className="btn-danger w-full text-sm"
          >
            {t('customers.delete')}
          </button>
        )}
      </form>
    </div>
  );
}
