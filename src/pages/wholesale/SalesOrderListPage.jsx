import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import orderService from '@/services/order.service';
import { useViewPreference } from '@/hooks/useViewPreference';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';
import ViewToggle from '@/components/common/ViewToggle';

const STATUSES = ['all', 'draft', 'confirmed', 'partially_invoiced', 'invoiced', 'cancelled'];

const STATUS_DOT = {
  draft: 'bg-neutral-400',
  confirmed: 'bg-blue-500',
  partially_invoiced: 'bg-amber-400',
  invoiced: 'bg-green-500',
  cancelled: 'bg-red-500',
};

function StatusBadge({ status }) {
  const colors = {
    draft: 'bg-neutral-100 text-neutral-600',
    confirmed: 'bg-blue-100 text-blue-700',
    partially_invoiced: 'bg-amber-100 text-amber-700',
    invoiced: 'bg-green-100 text-green-700',
    cancelled: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${colors[status] || colors.draft}`}>
      {status.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
    </span>
  );
}

function OrderTableRow({ order, onClick }) {
  const date = order.order_date ? formatDate(order.order_date) : '—';
  const dotClass = STATUS_DOT[order.status] || 'bg-neutral-400';
  return (
    <button
      onClick={onClick}
      className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
    >
      <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">
        {order.party_name}
      </span>
      <span className="text-xs text-neutral-muted w-20 shrink-0">{date}</span>
      <span className="text-xs font-mono text-neutral-text w-20 shrink-0 text-right">
        {formatCurrency(order.total_amount)}
      </span>
      <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
    </button>
  );
}

export default function SalesOrderListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [view, setView] = useViewPreference('wholesale-orders');

  const [orders, setOrders] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeStatus, setActiveStatus] = useState('all');
  const [isLoading, setIsLoading] = useState(false);

  const loadOrders = useCallback(async (query, status, page) => {
    setIsLoading(true);
    try {
      const result = await orderService.searchOrders(query, { status, page });
      setOrders(result.orders);
      setTotalCount(result.totalCount);
      setTotalPages(Math.ceil(result.totalCount / 20) || 1);
    } catch (err) {
      console.error('[SalesOrderListPage]', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders(searchQuery, activeStatus, currentPage);
  }, [searchQuery, activeStatus, currentPage, loadOrders]);

  return (
    <div className="p-4 pb-24">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-neutral-text">{t('wholesale.salesOrders')}</h1>
        <div className="flex items-center gap-2">
          <ViewToggle view={view} onToggle={setView} />
          <button onClick={() => navigate('/wholesale/orders/new')} className="btn-primary text-sm px-3 py-1.5">
            + {t('wholesale.newOrder')}
          </button>
        </div>
      </div>

      <input
        type="text"
        value={searchQuery}
        onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
        placeholder={t('common.search')}
        className="input-field text-sm mb-3"
      />

      <div className="flex gap-2 mb-4 overflow-x-auto">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => { setActiveStatus(s); setCurrentPage(1); }}
            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              activeStatus === s ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-muted'
            }`}
          >
            {s === 'all' ? t('wholesale.filters.all') : s.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="text-center py-8 text-neutral-muted text-sm">{t('common.loading')}</div>
      ) : orders.length === 0 ? (
        <div className="text-center py-12 text-neutral-muted">
          <div className="text-4xl mb-3">📋</div>
          <p className="text-sm font-medium">{t('common.noData')}</p>
          <button onClick={() => navigate('/wholesale/orders/new')} className="mt-3 btn-primary text-sm">
            {t('wholesale.newOrder')}
          </button>
        </div>
      ) : view === 'table' ? (
        <div className="card overflow-hidden divide-y divide-neutral-border/30">
          <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
            <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Party</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20">Date</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20 text-right">Amount</span>
            <span className="w-2 shrink-0" />
          </div>
          {orders.map((order) => (
            <OrderTableRow
              key={order.id}
              order={order}
              onClick={() => navigate(`/wholesale/orders/${order.id}`)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {orders.map((order) => (
            <button
              key={order.id}
              onClick={() => navigate(`/wholesale/orders/${order.id}`)}
              className="card p-3 text-left w-full"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold text-neutral-text">{order.order_no}</span>
                <StatusBadge status={order.status} />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-neutral-text">{order.party_name}</p>
                  <p className="text-xs text-neutral-muted mt-0.5">{formatDate(order.order_date)}</p>
                </div>
                <p className="text-sm font-mono font-semibold text-neutral-text">{formatCurrency(order.total_amount)}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <button disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => p - 1)} className="text-sm text-primary disabled:text-neutral-muted">
            {t('pagination.previous')}
          </button>
          <span className="text-xs text-neutral-muted">{t('pagination.page', { current: currentPage, total: totalPages })}</span>
          <button disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)} className="text-sm text-primary disabled:text-neutral-muted">
            {t('pagination.next')}
          </button>
        </div>
      )}
    </div>
  );
}
