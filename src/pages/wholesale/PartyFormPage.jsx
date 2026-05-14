import { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import partyService from '@/services/party.service';
import salesmanService from '@/services/salesman.service';
import { INDIAN_STATES } from '@/constants/indian-states';
import { rupeeToPaise, paiseToRupee } from '@/utils/money';

const EMPTY_FORM = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  drugLicenseNo: '',
  gstin: '',
  state: '',
  stateCode: '',
  address: '',
  city: '',
  pincode: '',
  category: 'B',
  creditLimitRupees: '',
  creditDays: '30',
  salesmanId: '',
  beatId: '',
};

export default function PartyFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [salesmen, setSalesmen] = useState([]);
  const [beats, setBeats] = useState([]);

  const isEditing = Boolean(id);
  const returnTo = searchParams.get('returnTo');

  useEffect(() => {
    salesmanService.getAllSalesmen().then((s) => setSalesmen(s || [])).catch(() => {});
    salesmanService.getAllBeats().then((b) => setBeats(b || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (isEditing) {
      setIsLoading(true);
      partyService.getPartyById(id).then((party) => {
        if (party) {
          setForm({
            name: party.name || '',
            contactPerson: party.contact_person || '',
            phone: party.phone || '',
            email: party.email || '',
            drugLicenseNo: party.drug_license_no || '',
            gstin: party.gstin || '',
            state: party.state || '',
            stateCode: party.state_code || '',
            address: party.address || '',
            city: party.city || '',
            pincode: party.pincode || '',
            category: party.category || 'B',
            creditLimitRupees: party.credit_limit ? String(paiseToRupee(party.credit_limit)) : '',
            creditDays: party.credit_days ? String(party.credit_days) : '30',
            salesmanId: party.salesman_id || '',
            beatId: party.beat_id || '',
          });
        }
        setIsLoading(false);
      }).catch((err) => {
        console.error('[PartyFormPage] load:', err);
        setIsLoading(false);
        showToast({ message: t('toast.loadFailed'), type: 'error' });
      });
    }
  }, [id, isEditing]);

  const set = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: null }));
  };

  const handleStateChange = (e) => {
    const name = e.target.value;
    set('state', name);
    const found = INDIAN_STATES.find((s) => s.name === name);
    setForm((prev) => ({ ...prev, state: name, stateCode: found ? found.code : '' }));
  };

  const validate = () => {
    const newErrors = {};
    if (!form.name.trim()) newErrors.name = 'Required';
    if (!form.drugLicenseNo.trim()) newErrors.drugLicenseNo = 'Drug License No. is required';
    if (!form.phone.trim()) newErrors.phone = 'Phone is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setIsSaving(true);
    try {
      const data = {
        name: form.name,
        contactPerson: form.contactPerson,
        phone: form.phone,
        email: form.email,
        drugLicenseNo: form.drugLicenseNo,
        gstin: form.gstin,
        state: form.state,
        stateCode: form.stateCode,
        address: form.address,
        city: form.city,
        pincode: form.pincode,
        category: form.category,
        creditLimit: form.creditLimitRupees ? rupeeToPaise(parseFloat(form.creditLimitRupees) || 0) : 0,
        creditDays: parseInt(form.creditDays) || 30,
        salesmanId: form.salesmanId || null,
        beatId: form.beatId || null,
      };

      if (isEditing) {
        await partyService.updateParty(id, data);
      } else {
        await partyService.createParty(data);
      }

      showToast({ message: t('wholesale.partySaved'), type: 'success' });

      if (returnTo) {
        navigate(returnTo);
      } else {
        navigate('/wholesale/parties');
      }
    } catch (err) {
      console.error('[PartyFormPage] Save error:', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <div className="p-4 text-neutral-muted text-sm">{t('common.loading')}</div>;
  }

  return (
    <div className="p-4 pb-24">
      <BackButton className="mb-3" />

      <h1 className="text-lg font-semibold text-neutral-text mb-4">
        {isEditing ? t('common.edit') : t('wholesale.addParty')}
      </h1>

      <div className="flex flex-col gap-3">
        {/* Party Name */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('wholesale.partyName')} <span className="text-danger">*</span>
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => set('name', e.target.value)}
            className={`input-field text-sm ${errors.name ? 'border-danger' : ''}`}
          />
          {errors.name && <p className="text-danger text-xs mt-0.5">{errors.name}</p>}
        </div>

        {/* Contact Person + Phone */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('wholesale.contactPerson')}
            </label>
            <input
              type="text"
              value={form.contactPerson}
              onChange={(e) => set('contactPerson', e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('wholesale.phone')} <span className="text-danger">*</span>
            </label>
            <input
              type="tel"
              inputMode="numeric"
              value={form.phone}
              onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
              className={`input-field text-sm ${errors.phone ? 'border-danger' : ''}`}
              maxLength={10}
            />
            {errors.phone && <p className="text-danger text-xs mt-0.5">{errors.phone}</p>}
          </div>
        </div>

        {/* Drug License + GSTIN */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('wholesale.drugLicenseNo')} <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              value={form.drugLicenseNo}
              onChange={(e) => set('drugLicenseNo', e.target.value)}
              className={`input-field text-sm ${errors.drugLicenseNo ? 'border-danger' : ''}`}
            />
            {errors.drugLicenseNo && <p className="text-danger text-xs mt-0.5">{errors.drugLicenseNo}</p>}
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('wholesale.gstin')}
            </label>
            <input
              type="text"
              value={form.gstin}
              onChange={(e) => set('gstin', e.target.value.toUpperCase())}
              placeholder="27AABCU9603R1ZM"
              className="input-field text-sm"
            />
          </div>
        </div>

        {/* State + City */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('wholesale.state')}
            </label>
            <select
              value={form.state}
              onChange={handleStateChange}
              className="input-field text-sm"
            >
              <option value="">Select state...</option>
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.name}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('wholesale.city')}
            </label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => set('city', e.target.value)}
              className="input-field text-sm"
            />
          </div>
        </div>

        {/* Address + Pincode */}
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('wholesale.address')}
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => set('address', e.target.value)}
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('wholesale.pincode')}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={form.pincode}
              onChange={(e) => set('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
              maxLength={6}
              className="input-field text-sm"
            />
          </div>
        </div>

        {/* Category */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('wholesale.category')}
          </label>
          <div className="flex gap-2">
            {[
              { cat: 'A', selected: 'bg-green-600 border-green-600 text-white', unselected: 'bg-green-50 border-green-200 text-green-700' },
              { cat: 'B', selected: 'bg-blue-600 border-blue-600 text-white',   unselected: 'bg-blue-50 border-blue-200 text-blue-700' },
              { cat: 'C', selected: 'bg-neutral-500 border-neutral-500 text-white', unselected: 'bg-neutral-100 border-neutral-300 text-neutral-600' },
            ].map(({ cat, selected, unselected }) => (
              <button
                key={cat}
                type="button"
                onClick={() => set('category', cat)}
                className={`flex-1 py-2 rounded-lg border transition-colors flex flex-col items-center gap-0.5 ${
                  form.category === cat ? selected : unselected
                }`}
              >
                <span className="text-sm font-semibold">{t(`wholesale.categories.${cat.toLowerCase()}`)}</span>
                <span className="text-[10px] font-normal opacity-80">
                  {t(`wholesale.categories.${cat.toLowerCase()}_hint`)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Credit Limit + Credit Days */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('wholesale.creditLimit')} (₹)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={form.creditLimitRupees}
              onChange={(e) => set('creditLimitRupees', e.target.value)}
              placeholder="0.00"
              className="input-field text-sm"
              min={0}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('wholesale.creditDays')}
            </label>
            <input
              type="number"
              inputMode="numeric"
              value={form.creditDays}
              onChange={(e) => set('creditDays', e.target.value)}
              placeholder="30"
              className="input-field text-sm"
              min={0}
            />
          </div>
        </div>

        {/* Email */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">
            {t('wholesale.email')} (optional)
          </label>
          <input
            type="email"
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            className="input-field text-sm"
          />
        </div>

        {/* Salesman + Beat */}
        {salesmen.length > 0 && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">Salesman</label>
              <select value={form.salesmanId} onChange={(e) => set('salesmanId', e.target.value)} className="input-field text-sm">
                <option value="">None</option>
                {salesmen.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">Beat</label>
              <select value={form.beatId} onChange={(e) => set('beatId', e.target.value)} className="input-field text-sm">
                <option value="">None</option>
                {beats.filter((b) => !form.salesmanId || b.salesman_id === form.salesmanId).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Save */}
      <button
        onClick={handleSave}
        disabled={isSaving}
        className="btn-primary w-full mt-6"
      >
        {isSaving ? t('common.loading') : t('common.save')}
      </button>
    </div>
  );
}
