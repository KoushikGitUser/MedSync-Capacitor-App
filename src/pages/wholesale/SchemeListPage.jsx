import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useToast from '@/hooks/useToast';
import schemeService from '@/services/scheme.service';
import { useViewPreference } from '@/hooks/useViewPreference';
import { formatDate } from '@/utils/date';
import ViewToggle from '@/components/common/ViewToggle';

function SchemeBadge({ type }) {
  const colors = { free_qty: 'bg-green-100 text-green-700', discount: 'bg-blue-100 text-blue-700' };
  return (
    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${colors[type] || 'bg-neutral-100 text-neutral-600'}`}>
      {type === 'free_qty' ? 'Free Qty' : 'Discount'}
    </span>
  );
}

function SchemeTableRow({ scheme, today, onEdit, onDelete }) {
  const isExpired = scheme.valid_to < today;
  return (
    <div className="flex items-center w-full px-3 py-2.5 gap-2">
      <span className={`flex-1 min-w-0 text-xs font-medium truncate ${isExpired ? 'text-neutral-muted' : 'text-neutral-text'}`}>
        {scheme.name}
      </span>
      <span className="text-xs text-neutral-muted w-16 shrink-0">
        {scheme.type === 'free_qty' ? 'Free' : 'Disc'}
      </span>
      <span className={`text-xs w-20 shrink-0 text-right ${isExpired ? 'text-danger' : 'text-neutral-muted'}`}>
        {isExpired ? 'Expired' : formatDate(scheme.valid_to)}
      </span>
    </div>
  );
}

export default function SchemeListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [view, setView] = useViewPreference('wholesale-schemes');

  const [schemes, setSchemes] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const load = async (all) => {
    setIsLoading(true);
    try {
      const data = await schemeService.getAllSchemes({ activeOnly: !all });
      setSchemes(data || []);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { load(showAll); }, [showAll]);

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Deactivate scheme "${name}"?`)) return;
    try {
      await schemeService.deleteScheme(id);
      showToast({ message: t('wholesale.schemeDeleted'), type: 'success' });
      load(showAll);
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="p-4 pb-24">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-neutral-text">{t('wholesale.schemes')}</h1>
        <div className="flex items-center gap-2">
          <ViewToggle view={view} onToggle={setView} />
          <button onClick={() => navigate('/wholesale/schemes/new')} className="btn-primary text-sm px-3 py-1.5">
            + {t('wholesale.newScheme')}
          </button>
        </div>
      </div>

      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setShowAll(false)}
          className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${!showAll ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-muted'}`}
        >
          Active
        </button>
        <button
          onClick={() => setShowAll(true)}
          className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${showAll ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-muted'}`}
        >
          All
        </button>
      </div>

      {isLoading ? (
        <div className="text-center py-8 text-neutral-muted text-sm">{t('common.loading')}</div>
      ) : schemes.length === 0 ? (
        <div className="text-center py-12 text-neutral-muted">
          <div className="text-4xl mb-3">🎯</div>
          <p className="text-sm font-medium">{t('common.noData')}</p>
          <button onClick={() => navigate('/wholesale/schemes/new')} className="mt-3 btn-primary text-sm">
            {t('wholesale.newScheme')}
          </button>
        </div>
      ) : view === 'table' ? (
        <div className="card overflow-hidden divide-y divide-neutral-border/30">
          <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
            <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Name</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-16">Type</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20 text-right">Valid To</span>
          </div>
          {schemes.map((scheme) => (
            <SchemeTableRow
              key={scheme.id}
              scheme={scheme}
              today={today}
              onEdit={() => navigate(`/wholesale/schemes/${scheme.id}/edit`)}
              onDelete={() => handleDelete(scheme.id, scheme.name)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {schemes.map((scheme) => {
            const isExpired = scheme.valid_to < today;
            return (
              <div key={scheme.id} className={`card p-3 ${isExpired ? 'opacity-60' : ''}`}>
                <div className="flex items-start justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-neutral-text">{scheme.name}</span>
                    <SchemeBadge type={scheme.type} />
                    {isExpired && <span className="text-[10px] text-danger font-medium">Expired</span>}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => navigate(`/wholesale/schemes/${scheme.id}/edit`)} className="text-xs text-primary font-medium">
                      {t('common.edit')}
                    </button>
                    <button onClick={() => handleDelete(scheme.id, scheme.name)} className="text-xs text-danger font-medium">
                      {t('common.delete')}
                    </button>
                  </div>
                </div>
                <div className="flex gap-3 text-[10px] text-neutral-muted">
                  <span>Scope: {scheme.scope}</span>
                  {scheme.type === 'free_qty' && scheme.free_qty > 0 && (
                    <span>Buy {scheme.min_qty} + {scheme.free_qty} free</span>
                  )}
                  {scheme.type === 'discount' && scheme.discount_percent > 0 && (
                    <span>Discount: {scheme.discount_percent}%</span>
                  )}
                  <span>{formatDate(scheme.valid_from)} → {formatDate(scheme.valid_to)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
