import { useState, useEffect, useRef } from 'react';
import usePharmacyStore from '@/stores/pharmacyStore';
import { settingsService } from '@/services/settings.service';
import useToast from '@/hooks/useToast';

function ImageUploadField({ label, value, onChange }) {
  const inputRef = useRef(null);

  function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => onChange(ev.target.result);
    reader.readAsDataURL(file);
    // reset so same file can be re-selected
    e.target.value = '';
  }

  return (
    <div>
      <label className="text-xs font-medium text-neutral-text mb-1 block">{label}</label>
      {value ? (
        <div className="flex items-center gap-3">
          <img src={value} alt={label} className="h-16 w-auto max-w-[160px] object-contain border border-neutral-border rounded" />
          <button
            type="button"
            onClick={() => onChange('')}
            className="text-xs text-danger font-medium"
          >
            Remove
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="border-2 border-dashed border-neutral-border rounded-lg p-4 w-full text-center text-sm text-neutral-muted hover:border-primary hover:text-primary transition-colors"
        >
          Tap to upload image
        </button>
      )}
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
    </div>
  );
}

export default function InvoiceSettingsModal({ onClose }) {
  const { showToast } = useToast();
  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  const updatePharmacy = usePharmacyStore((s) => s.updatePharmacy);

  const [form, setForm] = useState({
    logo: '',
    bank_name: '',
    bank_branch: '',
    bank_account_no: '',
    bank_ifsc: '',
    upi_id: '',
    payment_qr: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (pharmacy) {
      setForm({
        logo: pharmacy.logo || '',
        bank_name: pharmacy.bank_name || '',
        bank_branch: pharmacy.bank_branch || '',
        bank_account_no: pharmacy.bank_account_no || '',
        bank_ifsc: pharmacy.bank_ifsc || '',
        upi_id: pharmacy.upi_id || '',
        payment_qr: pharmacy.payment_qr || '',
      });
    }
  }, [pharmacy]);

  function handleChange(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!pharmacy?.id) return;
    setIsSubmitting(true);
    try {
      await settingsService.updatePharmacyInfo(pharmacy.id, form);
      updatePharmacy(form);
      showToast({ message: 'Invoice settings saved', type: 'success' });
      onClose();
    } catch {
      showToast({ message: 'Failed to save. Please try again.', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[200] bg-white flex flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 p-4 border-b border-neutral-border flex-shrink-0">
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors">
          <svg className="w-5 h-5 text-neutral-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h2 className="text-base font-semibold text-neutral-text">Invoice Settings</h2>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Logo */}
        <div>
          <p className="text-xs font-semibold text-neutral-muted uppercase tracking-wide mb-2">Business Logo</p>
          <ImageUploadField
            label="Logo (appears at top-left of PDF invoice)"
            value={form.logo}
            onChange={(v) => handleChange('logo', v)}
          />
          <p className="text-[10px] text-neutral-muted mt-1">Recommended: PNG with transparent background, 200×80px</p>
        </div>

        {/* Bank Details */}
        <div>
          <p className="text-xs font-semibold text-neutral-muted uppercase tracking-wide mb-2">Bank Details</p>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-neutral-text mb-1 block">Bank Name</label>
                <input
                  type="text"
                  value={form.bank_name}
                  onChange={(e) => handleChange('bank_name', e.target.value)}
                  className="input-field text-sm w-full"
                  placeholder="e.g. State Bank of India"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-neutral-text mb-1 block">Branch</label>
                <input
                  type="text"
                  value={form.bank_branch}
                  onChange={(e) => handleChange('bank_branch', e.target.value)}
                  className="input-field text-sm w-full"
                  placeholder="e.g. Andheri West"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-neutral-text mb-1 block">Account Number</label>
              <input
                type="text"
                value={form.bank_account_no}
                onChange={(e) => handleChange('bank_account_no', e.target.value)}
                className="input-field text-sm w-full"
                placeholder="e.g. 1234567890"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-neutral-text mb-1 block">IFSC Code</label>
                <input
                  type="text"
                  value={form.bank_ifsc}
                  onChange={(e) => handleChange('bank_ifsc', e.target.value.toUpperCase())}
                  className="input-field text-sm w-full"
                  placeholder="e.g. SBIN0012345"
                  maxLength={11}
                />
              </div>
              <div>
                <label className="text-xs font-medium text-neutral-text mb-1 block">UPI ID</label>
                <input
                  type="text"
                  value={form.upi_id}
                  onChange={(e) => handleChange('upi_id', e.target.value)}
                  className="input-field text-sm w-full"
                  placeholder="e.g. shop@upi"
                />
              </div>
            </div>
          </div>
        </div>

        {/* QR Code */}
        <div>
          <p className="text-xs font-semibold text-neutral-muted uppercase tracking-wide mb-2">Payment QR Code</p>
          <ImageUploadField
            label="QR Code image (appears at bottom-right of PDF invoice)"
            value={form.payment_qr}
            onChange={(v) => handleChange('payment_qr', v)}
          />
          <p className="text-[10px] text-neutral-muted mt-1">Upload a square QR code image (PNG recommended)</p>
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-2 pb-safe-bottom">
          <button type="button" onClick={onClose} className="btn-outline flex-1 text-sm">
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary flex-1 text-sm disabled:opacity-50"
          >
            {isSubmitting ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
