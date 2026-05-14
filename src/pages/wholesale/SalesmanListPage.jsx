import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import salesmanService from '@/services/salesman.service';
import { useViewPreference } from '@/hooks/useViewPreference';
import { formatCurrency } from '@/utils/money';
import ViewToggle from '@/components/common/ViewToggle';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function SalesmanModal({ salesman, onSave, onClose }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    name: salesman?.name || '',
    phone: salesman?.phone || '',
    email: salesman?.email || '',
    targetAmount: salesman?.target_amount ? (salesman.target_amount / 100) : '',
  });
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!form.name.trim()) return;
    setIsSaving(true);
    try {
      await salesmanService.saveSalesman({
        ...form,
        targetAmount: (parseFloat(form.targetAmount) || 0) * 100,
      }, salesman?.id);
      onSave();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-end">
      <div className="bg-white w-full rounded-t-2xl p-4 pb-8">
        <h2 className="text-base font-semibold mb-4">{salesman ? 'Edit Salesman' : 'Add Salesman'}</h2>
        <div className="flex flex-col gap-3">
          <input type="text" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="input-field text-sm" placeholder="Name *" />
          <input type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="input-field text-sm" placeholder="Phone" />
          <input type="number" value={form.targetAmount} onChange={(e) => setForm((f) => ({ ...f, targetAmount: e.target.value }))} className="input-field text-sm" placeholder="Monthly target (₹)" />
        </div>
        <div className="flex gap-3 mt-4">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text">Cancel</button>
          <button onClick={handleSave} disabled={isSaving || !form.name.trim()} className="btn-primary flex-1 text-sm">{isSaving ? t('common.loading') : t('common.save')}</button>
        </div>
      </div>
    </div>
  );
}

function BeatModal({ beat, salesmen, onSave, onClose }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    name: beat?.name || '',
    salesmanId: beat?.salesman_id || '',
    dayOfWeek: beat?.day_of_week !== null && beat?.day_of_week !== undefined ? beat.day_of_week : '',
    area: beat?.area || '',
  });
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!form.name.trim()) return;
    setIsSaving(true);
    try {
      await salesmanService.saveBeat({
        ...form,
        dayOfWeek: form.dayOfWeek !== '' ? parseInt(form.dayOfWeek) : null,
      }, beat?.id);
      onSave();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-end">
      <div className="bg-white w-full rounded-t-2xl p-4 pb-8">
        <h2 className="text-base font-semibold mb-4">{beat ? 'Edit Beat' : 'Add Beat'}</h2>
        <div className="flex flex-col gap-3">
          <input type="text" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="input-field text-sm" placeholder="Beat Name *" />
          <select value={form.salesmanId} onChange={(e) => setForm((f) => ({ ...f, salesmanId: e.target.value }))} className="input-field text-sm">
            <option value="">No Salesman</option>
            {salesmen.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={form.dayOfWeek} onChange={(e) => setForm((f) => ({ ...f, dayOfWeek: e.target.value }))} className="input-field text-sm">
            <option value="">No Day</option>
            {DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}
          </select>
          <input type="text" value={form.area} onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))} className="input-field text-sm" placeholder="Area" />
        </div>
        <div className="flex gap-3 mt-4">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text">Cancel</button>
          <button onClick={handleSave} disabled={isSaving || !form.name.trim()} className="btn-primary flex-1 text-sm">{isSaving ? t('common.loading') : t('common.save')}</button>
        </div>
      </div>
    </div>
  );
}

export default function SalesmanListPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [view, setView] = useViewPreference('wholesale-salesmen');

  const [salesmen, setSalesmen] = useState([]);
  const [beats, setBeats] = useState([]);
  const [activeTab, setActiveTab] = useState('salesmen');
  const [isLoading, setIsLoading] = useState(true);
  const [editingSalesman, setEditingSalesman] = useState(null);
  const [showSalesmanModal, setShowSalesmanModal] = useState(false);
  const [editingBeat, setEditingBeat] = useState(null);
  const [showBeatModal, setShowBeatModal] = useState(false);

  const load = async () => {
    setIsLoading(true);
    try {
      const [s, b] = await Promise.all([
        salesmanService.getAllSalesmen(),
        salesmanService.getAllBeats(),
      ]);
      setSalesmen(s || []);
      setBeats(b || []);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleDeleteSalesman = async (id) => {
    if (!window.confirm('Remove this salesman?')) return;
    try {
      await salesmanService.deleteSalesman(id);
      showToast({ message: 'Salesman removed', type: 'success' });
      load();
    } catch { showToast({ message: t('toast.saveFailed'), type: 'error' }); }
  };

  const handleDeleteBeat = async (id) => {
    if (!window.confirm('Remove this beat?')) return;
    try {
      await salesmanService.deleteBeat(id);
      showToast({ message: 'Beat removed', type: 'success' });
      load();
    } catch { showToast({ message: t('toast.saveFailed'), type: 'error' }); }
  };

  return (
    <div className="p-4 pb-24">
      <BackButton className="mb-3" />

      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-neutral-text">{t('wholesale.salesmenBeats')}</h1>
        <div className="flex items-center gap-2">
          <ViewToggle view={view} onToggle={setView} />
          <button
            onClick={() => activeTab === 'salesmen' ? setShowSalesmanModal(true) : setShowBeatModal(true)}
            className="btn-primary text-sm px-3 py-1.5"
          >
            + Add
          </button>
        </div>
      </div>

      <div className="flex gap-2 mb-4">
        {['salesmen', 'beats'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors ${activeTab === tab ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-muted'}`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="text-center py-8 text-neutral-muted text-sm">{t('common.loading')}</div>
      ) : activeTab === 'salesmen' ? (
        salesmen.length === 0 ? (
          <div className="text-center py-12 text-neutral-muted text-sm">{t('common.noData')}</div>
        ) : view === 'table' ? (
          <div className="card overflow-hidden divide-y divide-neutral-border/30">
            <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
              <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Name</span>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-28">Phone</span>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20 text-right">Target</span>
            </div>
            {salesmen.map((s) => (
              <button
                key={s.id}
                onClick={() => { setEditingSalesman(s); setShowSalesmanModal(true); }}
                className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
              >
                <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">{s.name}</span>
                <span className="text-xs text-neutral-muted w-28 shrink-0 truncate">{s.phone || '—'}</span>
                <span className="text-xs font-mono text-neutral-muted w-20 shrink-0 text-right">
                  {s.target_amount > 0 ? formatCurrency(s.target_amount) : '—'}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {salesmen.map((s) => (
              <div key={s.id} className="card p-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-neutral-text">{s.name}</p>
                  {s.phone && <p className="text-xs text-neutral-muted">{s.phone}</p>}
                  {s.target_amount > 0 && <p className="text-xs text-neutral-muted">Target: {formatCurrency(s.target_amount)}</p>}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { setEditingSalesman(s); setShowSalesmanModal(true); }} className="text-xs text-primary font-medium">{t('common.edit')}</button>
                  <button onClick={() => handleDeleteSalesman(s.id)} className="text-xs text-danger font-medium">{t('common.delete')}</button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* beats tab */
        beats.length === 0 ? (
          <div className="text-center py-12 text-neutral-muted text-sm">{t('common.noData')}</div>
        ) : view === 'table' ? (
          <div className="card overflow-hidden divide-y divide-neutral-border/30">
            <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
              <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Name</span>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-16">Day</span>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-28">Salesman</span>
            </div>
            {beats.map((b) => (
              <button
                key={b.id}
                onClick={() => { setEditingBeat(b); setShowBeatModal(true); }}
                className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
              >
                <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">{b.name}</span>
                <span className="text-xs text-neutral-muted w-16 shrink-0">
                  {b.day_of_week !== null && b.day_of_week !== undefined ? DAYS[b.day_of_week] : '—'}
                </span>
                <span className="text-xs text-neutral-muted w-28 shrink-0 truncate">
                  {b.salesman_name || '—'}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {beats.map((b) => (
              <div key={b.id} className="card p-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-neutral-text">{b.name}</p>
                  <div className="flex gap-2 text-xs text-neutral-muted mt-0.5">
                    {b.salesman_name && <span>{b.salesman_name}</span>}
                    {b.day_of_week !== null && b.day_of_week !== undefined && <span>· {DAYS[b.day_of_week]}</span>}
                    {b.area && <span>· {b.area}</span>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => { setEditingBeat(b); setShowBeatModal(true); }} className="text-xs text-primary font-medium">{t('common.edit')}</button>
                  <button onClick={() => handleDeleteBeat(b.id)} className="text-xs text-danger font-medium">{t('common.delete')}</button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {showSalesmanModal && (
        <SalesmanModal
          salesman={editingSalesman}
          onSave={() => { setShowSalesmanModal(false); setEditingSalesman(null); load(); showToast({ message: 'Saved', type: 'success' }); }}
          onClose={() => { setShowSalesmanModal(false); setEditingSalesman(null); }}
        />
      )}
      {showBeatModal && (
        <BeatModal
          beat={editingBeat}
          salesmen={salesmen}
          onSave={() => { setShowBeatModal(false); setEditingBeat(null); load(); showToast({ message: 'Saved', type: 'success' }); }}
          onClose={() => { setShowBeatModal(false); setEditingBeat(null); }}
        />
      )}
    </div>
  );
}
