import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import authService from '@/services/auth.service';
import { settingsService } from '@/services/settings.service';
import useToast from '@/hooks/useToast';
import {
  validateRequired,
  validatePhone,
  validateEmail,
  validatePassword,
} from '@/utils/validators';

const ASSIGNABLE_ROLES = ['manager', 'pharmacist', 'cashier'];

/**
 * Full-screen modal for adding a new staff user or editing an existing one.
 * @param {object|null} user - Existing user object for edit mode; null for add mode.
 */
export default function UserFormModal({ user, onClose, onSaved }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const isEdit = !!user;

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
    role: 'pharmacist',
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || '',
        phone: user.phone || '',
        email: user.email || '',
        password: '',
        role: user.role || 'pharmacist',
      });
    }
  }, [user]);

  function handleChange(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: null }));
  }

  function validate() {
    const newErrors = {};

    const nameCheck = validateRequired(form.name, t('settings.userName'));
    if (!nameCheck.valid) newErrors.name = nameCheck.error;

    const phoneCheck = validatePhone(form.phone);
    if (!phoneCheck.valid) newErrors.phone = phoneCheck.error;

    const emailCheck = validateEmail(form.email);
    if (!emailCheck.valid) newErrors.email = emailCheck.error;

    if (!isEdit || form.password) {
      const passCheck = validatePassword(form.password);
      if (!passCheck.valid) newErrors.password = passCheck.error;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      if (isEdit) {
        await settingsService.updateStaffUser(user.id, {
          name: form.name,
          phone: form.phone,
          email: form.email || null,
          role: form.role,
        });
        if (form.password) {
          await settingsService.updateStaffPassword(user.id, form.password);
        }
        showToast({ message: t('settings.userUpdated'), type: 'success' });
      } else {
        await authService.createStaffUser({
          name: form.name,
          phone: form.phone,
          email: form.email || null,
          password: form.password,
          role: form.role,
        });
        showToast({ message: t('settings.userCreated'), type: 'success' });
      }
      onSaved();
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[200] bg-white flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-neutral-border flex-shrink-0 bg-white">
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"
        >
          <svg className="w-5 h-5 text-neutral-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h2 className="text-base font-semibold text-neutral-text">
          {isEdit ? t('settings.editUser') : t('settings.addStaff')}
        </h2>
      </div>

      {/* Scrollable fields */}
      <form id="user-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Name */}
        <div>
          <label className="text-xs font-medium text-neutral-muted mb-1 block">
            {t('settings.userName')} <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => handleChange('name', e.target.value)}
            className={`input-field ${errors.name ? 'border-danger' : ''}`}
          />
          {errors.name && <p className="text-danger text-xs mt-1">{errors.name}</p>}
        </div>

        {/* Phone */}
        <div>
          <label className="text-xs font-medium text-neutral-muted mb-1 block">
            {t('settings.userPhone')} <span className="text-danger">*</span>
          </label>
          <input
            type="tel"
            value={form.phone}
            onChange={(e) => handleChange('phone', e.target.value)}
            className={`input-field ${errors.phone ? 'border-danger' : ''}`}
          />
          {errors.phone && <p className="text-danger text-xs mt-1">{errors.phone}</p>}
        </div>

        {/* Email */}
        <div>
          <label className="text-xs font-medium text-neutral-muted mb-1 block">
            {t('settings.userEmail')}
          </label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => handleChange('email', e.target.value)}
            className={`input-field ${errors.email ? 'border-danger' : ''}`}
          />
          {errors.email && <p className="text-danger text-xs mt-1">{errors.email}</p>}
        </div>

        {/* Password */}
        <div>
          <label className="text-xs font-medium text-neutral-muted mb-1 block">
            {isEdit ? t('settings.newPassword') : t('settings.userPassword')}
            {!isEdit && <span className="text-danger"> *</span>}
          </label>
          <input
            type="password"
            value={form.password}
            onChange={(e) => handleChange('password', e.target.value)}
            placeholder={isEdit ? t('settings.leaveBlankToKeep') : ''}
            className={`input-field ${errors.password ? 'border-danger' : ''}`}
          />
          {errors.password && <p className="text-danger text-xs mt-1">{errors.password}</p>}
        </div>

        {/* Role */}
        <div>
          <label className="text-xs font-medium text-neutral-muted mb-1 block">
            {t('settings.role')} <span className="text-danger">*</span>
          </label>
          <select
            value={form.role}
            onChange={(e) => handleChange('role', e.target.value)}
            className="input-field"
          >
            {ASSIGNABLE_ROLES.map((role) => (
              <option key={role} value={role}>
                {t(`settings.roles.${role}`)}
              </option>
            ))}
          </select>
        </div>
      </form>

      {/* Action buttons — outside scroll area, always visible */}
      <div
        className="flex gap-3 px-4 pt-3 pb-4 border-t border-neutral-border bg-white flex-shrink-0"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}
      >
        <button type="button" onClick={onClose} className="btn-outline flex-1">
          {t('common.cancel')}
        </button>
        <button
          type="submit"
          form="user-form"
          disabled={isSubmitting}
          className="btn-primary flex-1 disabled:opacity-50"
        >
          {isSubmitting ? t('common.loading') : t('common.save')}
        </button>
      </div>
    </div>
  );
}
