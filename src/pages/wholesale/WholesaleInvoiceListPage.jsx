import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import wholesaleService from '@/services/wholesale.service';
import { useViewPreference } from '@/hooks/useViewPreference';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';
import ViewToggle from '@/components/common/ViewToggle';
import CategoryBadge from '@/components/wholesale/CategoryBadge';

const FILTERS = ['all', 'unpaid', 'partial', 'paid', 'creditNotes'];

const STATUS_DOT = {
  paid: 'bg-green-500',
  partial: 'bg-amber-400',
  unpaid: 'bg-red-500',
};

function PaymentBadge({ status, isCreditNote }) {
  if (isCreditNote) {
    return (
      <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700">
        Credit Note
      </span>
    );
  }
  const colors = {
    paid: 'bg-green-100 text-green-700',
    partial: 'bg-amber-100 text-amber-700',
    unpaid: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${colors[status] || colors.unpaid}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function InvoiceTableRow({ inv, onClick }) {
  const dotClass = inv.is_credit_note === 1
    ? 'bg-purple-400'
    : (STATUS_DOT[inv.payment_status] || 'bg-neutral-300');
  return (
    <button
      onClick={onClick}
      className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
    >
      <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">
        {inv.party_name}
      </span>
      <span className="text-xs text-neutral-muted w-20 shrink-0 truncate">
        {inv.local_invoice_no}
      </span>
      <span className="text-xs text-neutral-muted w-20 shrink-0">
        {formatDate(inv.invoice_date)}
      </span>
      <span className="text-xs font-mono text-neutral-text w-20 shrink-0 text-right">
        {formatCurrency(inv.net_amount)}
      </span>
      <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
    </button>
  );
}

export default function WholesaleInvoiceListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [view, setView] = useViewPreference('wholesale-invoices');

  const [invoices, setInvoices] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [isLoading, setIsLoading] = useState(false);

  const loadInvoices = useCallback(async (query, filter, page) => {
    setIsLoading(true);
    try {
      const result = await wholesaleService.searchInvoices(query, { filter, page });
      setInvoices(result.invoices);
      setTotalCount(result.totalCount);
      setTotalPages(result.totalPages);
    } catch (err) {
      console.error('[WholesaleInvoiceListPage] Load error:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInvoices(searchQuery, activeFilter, currentPage);
  }, [searchQuery, activeFilter, currentPage, loadInvoices]);

  const handleSearch = (q) => {
    setSearchQuery(q);
    setCurrentPage(1);
  };

  const handleFilter = (f) => {
    setActiveFilter(f);
    setCurrentPage(1);
  };

  return (
    <div className="p-4 pb-24">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-neutral-text">{t('wholesale.invoices')}</h1>
        <div className="flex items-center gap-2">
          <ViewToggle view={view} onToggle={setView} />
          <button
            onClick={() => navigate('/wholesale/invoices/ocr-scan')}
            className="p-1.5 rounded-lg text-neutral-muted border border-neutral-border"
            aria-label={t('wholesale.scanInvoice')}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
            </svg>
          </button>
          <button
            onClick={() => navigate('/wholesale/invoices/new')}
            className="btn-primary text-sm px-3 py-1.5"
          >
            + {t('wholesale.newInvoice')}
          </button>
        </div>
      </div>

      {/* Search */}
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => handleSearch(e.target.value)}
        placeholder={t('common.search')}
        className="input-field text-sm mb-3"
      />

      {/* Filter Tabs */}
      <div className="flex gap-2 mb-4 overflow-x-auto">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => handleFilter(f)}
            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              activeFilter === f
                ? 'bg-primary text-white'
                : 'bg-neutral-100 text-neutral-muted'
            }`}
          >
            {t(`wholesale.filters.${f}`)}
          </button>
        ))}
      </div>

      {/* List */}
      {isLoading ? (
        <div className="text-center py-8 text-neutral-muted text-sm">{t('common.loading')}</div>
      ) : invoices.length === 0 ? (
        <div className="text-center py-12 text-neutral-muted">
          <div className="text-4xl mb-3">📋</div>
          <p className="text-sm font-medium">
            {searchQuery ? t('common.noData') : 'No invoices yet'}
          </p>
          {!searchQuery && (
            <button
              onClick={() => navigate('/wholesale/invoices/new')}
              className="mt-3 btn-primary text-sm"
            >
              {t('wholesale.newInvoice')}
            </button>
          )}
        </div>
      ) : view === 'table' ? (
        <div className="card overflow-hidden divide-y divide-neutral-border/30">
          <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
            <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Party</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20">Inv No</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20">Date</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20 text-right">Amount</span>
            <span className="w-2 shrink-0" />
          </div>
          {invoices.map((inv) => (
            <InvoiceTableRow
              key={inv.id}
              inv={inv}
              onClick={() => navigate(`/wholesale/invoices/${inv.id}`)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {invoices.map((inv) => (
            <button
              key={inv.id}
              onClick={() => navigate(`/wholesale/invoices/${inv.id}`)}
              className="card p-3 text-left w-full"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold text-neutral-text">
                  {inv.local_invoice_no}
                </span>
                <PaymentBadge status={inv.payment_status} isCreditNote={inv.is_credit_note === 1} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm text-neutral-text">{inv.party_name}</p>
                    <CategoryBadge category={inv.party_category} />
                  </div>
                  <p className="text-xs text-neutral-muted mt-0.5">{formatDate(inv.invoice_date)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-mono font-semibold text-neutral-text">
                    {formatCurrency(inv.net_amount)}
                  </p>
                  {inv.payment_status === 'partial' && (
                    <p className="text-[10px] text-neutral-muted">
                      Paid: {formatCurrency(inv.payment_amount)}
                    </p>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <button
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => p - 1)}
            className="text-sm text-primary disabled:text-neutral-muted"
          >
            {t('pagination.previous')}
          </button>
          <span className="text-xs text-neutral-muted">
            {t('pagination.page', { current: currentPage, total: totalPages })}
          </span>
          <button
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
            className="text-sm text-primary disabled:text-neutral-muted"
          >
            {t('pagination.next')}
          </button>
        </div>
      )}
    </div>
  );
}
