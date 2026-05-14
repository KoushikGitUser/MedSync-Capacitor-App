import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import salesService from '@/services/sales.service';
import { useViewPreference } from '@/hooks/useViewPreference';
import { formatCurrency } from '@/utils/money';
import ViewToggle from '@/components/common/ViewToggle';
import useToast from '@/hooks/useToast';

function CustomerTableRow({ customer, onClick }) {
  const outstanding = customer.outstanding_amount || 0;
  return (
    <button
      onClick={onClick}
      className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
    >
      <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">
        {customer.name}
      </span>
      <span className="text-xs text-neutral-muted w-28 shrink-0 truncate">
        {customer.phone || '—'}
      </span>
      <span className={`text-xs font-mono w-20 shrink-0 text-right ${outstanding > 0 ? 'text-danger' : 'text-neutral-muted'}`}>
        {outstanding > 0 ? formatCurrency(outstanding) : '—'}
      </span>
    </button>
  );
}

export default function CustomerListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [view, setView] = useViewPreference('customers');

  const [customers, setCustomers] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  const LIMIT = 20;

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      if (query.trim().length >= 2) {
        const results = await salesService.searchCustomers(query.trim());
        setCustomers(results);
        setTotalCount(results.length);
      } else {
        const { customers: rows, totalCount: total } = await salesService.getAllCustomers({ page, limit: LIMIT });
        setCustomers(rows);
        setTotalCount(total);
      }
    } catch (err) {
      console.error('[CustomerListPage] load error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [query, page]);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.max(1, Math.ceil(totalCount / LIMIT));

  return (
    <div className="p-4 pb-safe-bottom">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-lg font-semibold text-neutral-text">{t('customers.title')}</h1>
        <div className="flex items-center gap-2">
          <ViewToggle view={view} onToggle={setView} />
          <button
            onClick={() => navigate('/customers/new')}
            className="btn-primary text-sm px-3 py-1.5"
          >
            + {t('customers.add')}
          </button>
        </div>
      </div>

      {/* Search */}
      <input
        type="text"
        value={query}
        onChange={(e) => { setQuery(e.target.value); setPage(1); }}
        placeholder={t('customers.searchPlaceholder')}
        className="input-field text-sm mb-3"
      />

      {/* List */}
      {isLoading ? (
        <div className="flex justify-center py-8 text-neutral-muted text-sm">{t('common.loading')}</div>
      ) : customers.length === 0 ? (
        <div className="card p-6 text-center text-neutral-muted text-sm">{t('customers.empty')}</div>
      ) : view === 'table' ? (
        <div className="card overflow-hidden divide-y divide-neutral-border/30">
          <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
            <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Name</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-28">Phone</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20 text-right">Outstanding</span>
          </div>
          {customers.map((c) => (
            <CustomerTableRow
              key={c.id}
              customer={c}
              onClick={() => navigate(`/customers/${c.id}/edit`)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {customers.map((c) => (
            <button
              key={c.id}
              onClick={() => navigate(`/customers/${c.id}/edit`)}
              className="card p-3 text-left flex items-center justify-between active:scale-[0.99]"
            >
              <div>
                <p className="text-sm font-medium text-neutral-text">{c.name}</p>
                {c.phone && <p className="text-xs text-neutral-muted mt-0.5">{c.phone}</p>}
                {c.credit_limit > 0 && (
                  <p className="text-xs text-neutral-muted mt-0.5">
                    {t('customers.creditLimit')}: {formatCurrency(c.credit_limit)}
                  </p>
                )}
              </div>
              {c.outstanding_amount > 0 && (
                <span className="text-xs font-medium text-danger bg-danger/10 px-2 py-0.5 rounded-full">
                  {formatCurrency(c.outstanding_amount)}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && !query.trim() && (
        <div className="flex justify-center items-center gap-3 mt-4">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1.5 text-xs border border-neutral-border rounded-lg disabled:opacity-40"
          >
            {t('common.prev')}
          </button>
          <span className="text-xs text-neutral-muted">{page} / {totalPages}</span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 text-xs border border-neutral-border rounded-lg disabled:opacity-40"
          >
            {t('common.next')}
          </button>
        </div>
      )}
    </div>
  );
}
