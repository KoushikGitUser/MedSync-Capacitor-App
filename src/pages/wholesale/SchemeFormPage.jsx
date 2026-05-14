import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import schemeService from '@/services/scheme.service';

const SCOPES = ['medicine', 'manufacturer', 'category', 'all'];
const TYPES = ['free_qty', 'discount'];
const PARTY_CATEGORIES = ['', 'A', 'B', 'C'];

export default function SchemeFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const isEdit = !!id;

  const today = new Date().toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    name: '',
    type: 'free_qty',
    scope: 'medicine',
    medicineId: '',
    medicineName: '',
    manufacturer: '',
    category: '',
    partyCategory: '',
    minQty: '',
    freeQty: '',
    discountPercent: '',
    validFrom: today,
    validTo: nextMonth,
  });
  const [isSaving, setIsSaving] = useState(false);
  const [medQuery, setMedQuery] = useState('');
  const [medResults, setMedResults] = useState([]);

  useEffect(() => {
    if (isEdit) {
      schemeService.getSchemeById(id).then((scheme) => {
        if (scheme) {
          setForm({
            name: scheme.name || '',
            type: scheme.type || 'free_qty',
            scope: scheme.scope || 'medicine',
            medicineId: scheme.medicine_id || '',
            medicineName: '',
            manufacturer: scheme.manufacturer || '',
            category: scheme.category || '',
            partyCategory: scheme.party_category || '',
            minQty: scheme.min_qty || '',
            freeQty: scheme.free_qty || '',
            discountPercent: scheme.discount_percent || '',
            validFrom: scheme.valid_from || today,
            validTo: scheme.valid_to || nextMonth,
          });
        }
      });
    }
  }, [id, isEdit]); // eslint-disable-line react-hooks/exhaustive-deps

  const onChange = (field, val) => setForm((f) => ({ ...f, [field]: val }));

  const handleMedSearch = async (q) => {
    setMedQuery(q);
    onChange('medicineName', q);
    if (q.length < 2) { setMedResults([]); return; }
    try {
      const { db } = await import('@/services/db');
      if (!db.isReady()) {
        const meds = JSON.parse(localStorage.getItem('medsync:medicines') || '[]');
        setMedResults(meds.filter((m) => m.name.toLowerCase().includes(q.toLowerCase())).slice(0, 10));
        return;
      }
      const rows = await db.query(
        `SELECT id, name, manufacturer FROM medicines WHERE is_deleted = 0 AND name LIKE ? COLLATE NOCASE ORDER BY name LIMIT 10`,
        [`%${q}%`]
      );
      setMedResults(rows);
    } catch { setMedResults([]); }
  };

  const validate = () => {
    if (!form.name.trim()) { showToast({ message: 'Scheme name is required', type: 'error' }); return false; }
    if (form.scope === 'medicine' && !form.medicineId) { showToast({ message: 'Select a medicine', type: 'error' }); return false; }
    if (form.scope === 'manufacturer' && !form.manufacturer.trim()) { showToast({ message: 'Enter manufacturer name', type: 'error' }); return false; }
    if (form.type === 'free_qty' && (!form.minQty || !form.freeQty)) { showToast({ message: 'Enter min qty and free qty', type: 'error' }); return false; }
    if (form.type === 'discount' && !form.discountPercent) { showToast({ message: 'Enter discount percent', type: 'error' }); return false; }
    if (!form.validFrom || !form.validTo) { showToast({ message: 'Enter validity dates', type: 'error' }); return false; }
    return true;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setIsSaving(true);
    try {
      await schemeService.saveScheme({
        name: form.name.trim(),
        type: form.type,
        scope: form.scope,
        medicineId: form.scope === 'medicine' ? form.medicineId : null,
        manufacturer: form.scope === 'manufacturer' ? form.manufacturer.trim() : null,
        category: form.scope === 'category' ? form.category.trim() : null,
        partyCategory: form.partyCategory || null,
        minQty: parseInt(form.minQty) || 0,
        freeQty: parseInt(form.freeQty) || 0,
        discountPercent: parseFloat(form.discountPercent) || 0,
        validFrom: form.validFrom,
        validTo: form.validTo,
      }, isEdit ? id : undefined);
      showToast({ message: t('wholesale.schemeSaved'), type: 'success' });
      navigate('/wholesale/schemes');
    } catch (err) {
      console.error('[SchemeFormPage]', err);
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="p-4 pb-24">
      <BackButton className="mb-3" />

      <h1 className="text-lg font-semibold text-neutral-text mb-4">
        {isEdit ? t('wholesale.editScheme') : t('wholesale.newScheme')}
      </h1>

      <div className="flex flex-col gap-4">
        {/* Name */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">Scheme Name *</label>
          <input type="text" value={form.name} onChange={(e) => onChange('name', e.target.value)} className="input-field text-sm" placeholder="e.g. Buy 10 Get 1 Free" />
        </div>

        {/* Type */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">Scheme Type</label>
          <div className="flex gap-2">
            {TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => onChange('type', type)}
                className={`flex-1 py-1.5 rounded text-xs font-medium border transition-colors ${form.type === type ? 'bg-primary border-primary text-white' : 'border-neutral-border text-neutral-muted'}`}
              >
                {type === 'free_qty' ? 'Free Quantity' : 'Trade Discount'}
              </button>
            ))}
          </div>
        </div>

        {/* Scope */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">Applies To</label>
          <div className="flex gap-2 flex-wrap">
            {SCOPES.map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => onChange('scope', scope)}
                className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${form.scope === scope ? 'bg-primary border-primary text-white' : 'border-neutral-border text-neutral-muted'}`}
              >
                {scope.charAt(0).toUpperCase() + scope.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Scope-specific input */}
        {form.scope === 'medicine' && (
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">Medicine *</label>
            <input
              type="text"
              value={medQuery || form.medicineName}
              onChange={(e) => handleMedSearch(e.target.value)}
              className="input-field text-sm"
              placeholder="Search medicine..."
            />
            {medResults.length > 0 && (
              <div className="mt-1 bg-white border border-neutral-border rounded-lg shadow max-h-40 overflow-y-auto">
                {medResults.map((med) => (
                  <button
                    key={med.id}
                    type="button"
                    onClick={() => {
                      onChange('medicineId', med.id);
                      onChange('medicineName', med.name);
                      setMedQuery(med.name);
                      setMedResults([]);
                    }}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-neutral-surface/50 border-b border-neutral-border/50 last:border-0"
                  >
                    {med.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {form.scope === 'manufacturer' && (
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">Manufacturer *</label>
            <input type="text" value={form.manufacturer} onChange={(e) => onChange('manufacturer', e.target.value)} className="input-field text-sm" />
          </div>
        )}
        {form.scope === 'category' && (
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">Medicine Category *</label>
            <input type="text" value={form.category} onChange={(e) => onChange('category', e.target.value)} className="input-field text-sm" />
          </div>
        )}

        {/* Values */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">Min Qty *</label>
            <input type="number" min="1" value={form.minQty} onChange={(e) => onChange('minQty', e.target.value)} className="input-field text-sm" placeholder="e.g. 10" />
          </div>
          {form.type === 'free_qty' ? (
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">Free Qty *</label>
              <input type="number" min="1" value={form.freeQty} onChange={(e) => onChange('freeQty', e.target.value)} className="input-field text-sm" placeholder="e.g. 1" />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-neutral-text mb-1">Discount % *</label>
              <input type="number" min="0.01" max="100" step="0.01" value={form.discountPercent} onChange={(e) => onChange('discountPercent', e.target.value)} className="input-field text-sm" placeholder="e.g. 5.5" />
            </div>
          )}
        </div>

        {/* Party Category Filter */}
        <div>
          <label className="block text-xs font-medium text-neutral-text mb-1">Party Category (optional)</label>
          <div className="flex gap-2">
            {PARTY_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => onChange('partyCategory', cat)}
                className={`flex-1 py-1.5 rounded text-xs font-medium border transition-colors ${form.partyCategory === cat ? 'bg-primary border-primary text-white' : 'border-neutral-border text-neutral-muted'}`}
              >
                {cat || 'All'}
              </button>
            ))}
          </div>
        </div>

        {/* Validity */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">Valid From *</label>
            <input type="date" value={form.validFrom} onChange={(e) => onChange('validFrom', e.target.value)} className="input-field text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">Valid To *</label>
            <input type="date" value={form.validTo} onChange={(e) => onChange('validTo', e.target.value)} className="input-field text-sm" />
          </div>
        </div>

        <button onClick={handleSave} disabled={isSaving} className="btn-primary text-sm py-2.5 font-semibold">
          {isSaving ? t('common.loading') : t('common.save')}
        </button>
      </div>
    </div>
  );
}
