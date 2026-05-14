import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import usePurchases from '@/hooks/usePurchases';
import usePermissions from '@/hooks/usePermissions';
import { useViewPreference } from '@/hooks/useViewPreference';
import inventoryService from '@/services/inventory.service';
import { PERMISSIONS } from '@/constants/permissions';
import SearchBar from '@/components/common/SearchBar';
import EmptyState from '@/components/common/EmptyState';
import Pagination from '@/components/common/Pagination';
import LoadingSpinner from '@/components/common/LoadingSpinner';
import PurchaseCard from '@/components/purchase/PurchaseCard';
import PurchaseFilterTabs from '@/components/purchase/PurchaseFilterTabs';
import ViewToggle from '@/components/common/ViewToggle';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';

const STATUS_STYLE = {
  pending:   'text-warning bg-warning/10',
  received:  'text-success bg-success/10',
  cancelled: 'text-neutral-muted bg-neutral-surface',
};

const STATUS_DOT = {
  paid:      'bg-success',
  partial:   'bg-warning',
  unpaid:    'bg-danger',
  pending:   'bg-warning',
  received:  'bg-success',
  cancelled: 'bg-neutral-muted',
};

function PurchaseOrderCard({ order, onReceive, onView }) {
  const date = order.po_date ? new Date(order.po_date).toLocaleDateString('en-IN') : '';
  const isPending = order.status === 'pending';
  const badgeClass = STATUS_STYLE[order.status] || STATUS_STYLE.pending;

  return (
    <div className="card p-3 flex flex-col gap-2">
      <button className="flex items-start justify-between w-full text-left" onClick={() => onView(order)}>
        <div>
          <p className="text-sm font-semibold text-neutral-text">{order.po_number}</p>
          <p className="text-xs text-neutral-muted mt-0.5">{order.supplier_name || '—'}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${badgeClass}`}>
            {order.status}
          </span>
          <span className="text-xs text-neutral-muted">{date}</span>
        </div>
      </button>
      {order.total_amount > 0 && (
        <p className="text-xs text-neutral-muted">Est. {formatCurrency(order.total_amount)}</p>
      )}
      <div className="flex gap-2 mt-1">
        <button
          onClick={() => onView(order)}
          className="flex-1 py-2 rounded-lg border border-neutral-border text-neutral-text text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
          View
        </button>
        {isPending && (
          <button
            onClick={() => onReceive(order)}
            className="flex-1 py-2 rounded-lg bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
            </svg>
            Receive Stock
          </button>
        )}
      </div>
    </div>
  );
}

function OrderTableRow({ order, onView }) {
  const date = order.po_date ? formatDate(order.po_date) : '—';
  const dotClass = STATUS_DOT[order.status] || 'bg-neutral-muted';
  return (
    <button
      onClick={() => onView(order)}
      className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
    >
      <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">
        {order.supplier_name || order.po_number || '—'}
      </span>
      <span className="text-xs text-neutral-muted w-20 shrink-0">{date}</span>
      <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
    </button>
  );
}

function PurchaseTableRow({ purchase, onClick }) {
  const date = purchase.invoice_date ? formatDate(purchase.invoice_date) : '—';
  const dotClass = STATUS_DOT[purchase.payment_status] || 'bg-neutral-muted';
  return (
    <button
      onClick={onClick}
      className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
    >
      <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">
        {purchase.supplier_name || '—'}
      </span>
      <span className="text-xs text-neutral-muted w-20 shrink-0">{date}</span>
      <span className="text-xs font-mono text-neutral-text w-20 shrink-0 text-right">
        {formatCurrency(purchase.net_amount || 0)}
      </span>
      <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
    </button>
  );
}

export default function PurchaseListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const [view, setView] = useViewPreference('purchases');

  const {
    purchases,
    totalCount,
    currentPage,
    totalPages,
    isLoading,
    searchQuery,
    activeFilter,
    setSearchQuery,
    setActiveFilter,
    setPage,
  } = usePurchases();

  const [allOrders, setAllOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');

  const loadOrders = () => {
    setOrdersLoading(true);
    inventoryService.getAllPurchaseOrders()
      .then(setAllOrders)
      .catch(() => setAllOrders([]))
      .finally(() => setOrdersLoading(false));
  };

  useEffect(() => {
    if (activeFilter === 'orders') {
      loadOrders();
    }
  }, [activeFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-fetch orders on every mount so navigating back always shows fresh data
  useEffect(() => {
    if (activeFilter === 'orders') {
      loadOrders();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredOrders = orderStatusFilter === 'all'
    ? allOrders
    : allOrders.filter((o) => o.status === orderStatusFilter);

  const handleReceiveAgainstOrder = (order) => {
    navigate(`/purchases/new?poId=${order.id}`);
  };

  const handleViewOrder = (order) => {
    navigate(`/purchases/orders/${order.id}`);
  };

  return (
    <div className="p-4 pb-32 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-neutral-text">
          {t('purchases.title')}
          {activeFilter !== 'orders' && totalCount > 0 && (
            <span className="text-xs font-normal text-neutral-muted ml-2">({totalCount})</span>
          )}
        </h1>
        <div className="flex items-center gap-2">
          <ViewToggle view={view} onToggle={setView} />
          {can(PERMISSIONS.CREATE_PURCHASE) && (
            <button
              onClick={() => navigate('/purchases/ocr-scan')}
              className="p-1.5 rounded-lg text-primary"
              aria-label={t('purchases.scanInvoice')}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
              </svg>
            </button>
          )}
          {can(PERMISSIONS.VIEW_PURCHASES) && (
            <button
              onClick={() => navigate('/suppliers')}
              className="text-xs text-primary font-medium"
            >
              {t('suppliers.title')}
            </button>
          )}
        </div>
      </div>

      {activeFilter !== 'orders' && (
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder={t('common.search')}
        />
      )}

      <PurchaseFilterTabs
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
      />

      {/* ── Orders tab ── */}
      {activeFilter === 'orders' ? (
        <>
          {/* Status filter chips */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {['all', 'pending', 'received', 'cancelled'].map((s) => (
              <button
                key={s}
                onClick={() => setOrderStatusFilter(s)}
                className={`flex-shrink-0 px-3 py-1 rounded-full text-xs font-semibold capitalize border transition-colors ${
                  orderStatusFilter === s
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-neutral-muted border-neutral-border'
                }`}
              >
                {s === 'all' ? `All (${allOrders.length})` : `${s.charAt(0).toUpperCase() + s.slice(1)} (${allOrders.filter((o) => o.status === s).length})`}
              </button>
            ))}
          </div>

          {ordersLoading ? (
            <LoadingSpinner />
          ) : filteredOrders.length === 0 ? (
            <EmptyState
              icon={
                <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
                </svg>
              }
              title={t('purchases.noOrders')}
              message={t('purchases.noOrdersMsg')}
              action={
                can(PERMISSIONS.CREATE_PURCHASE)
                  ? { label: t('purchases.newOrder'), onClick: () => navigate('/purchases/orders/new') }
                  : null
              }
            />
          ) : view === 'table' ? (
            <div className="card overflow-hidden divide-y divide-neutral-border/30">
              <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
                <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Supplier</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20">Date</span>
                <span className="w-2 shrink-0" />
              </div>
              {filteredOrders.map((order) => (
                <OrderTableRow
                  key={order.id}
                  order={order}
                  onView={handleViewOrder}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {filteredOrders.map((order) => (
                <PurchaseOrderCard
                  key={order.id}
                  order={order}
                  onReceive={handleReceiveAgainstOrder}
                  onView={handleViewOrder}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        /* ── GRN list ── */
        <>
          {isLoading ? (
            <LoadingSpinner />
          ) : purchases.length === 0 ? (
            <EmptyState
              icon={
                <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                </svg>
              }
              title={searchQuery ? t('purchases.noResults') : t('purchases.noPurchases')}
              message={searchQuery ? null : t('purchases.addFirst')}
              action={
                !searchQuery && can(PERMISSIONS.CREATE_PURCHASE)
                  ? { label: t('purchases.newPurchase'), onClick: () => navigate('/purchases/new') }
                  : null
              }
            />
          ) : view === 'table' ? (
            <div className="card overflow-hidden divide-y divide-neutral-border/30">
              <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
                <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Supplier</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20">Date</span>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20 text-right">Amount</span>
                <span className="w-2 shrink-0" />
              </div>
              {purchases.map((p) => (
                <PurchaseTableRow
                  key={p.id}
                  purchase={p}
                  onClick={() => navigate(`/purchases/${p.id}`)}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {purchases.map((p) => (
                <PurchaseCard
                  key={p.id}
                  purchase={p}
                  onClick={() => navigate(`/purchases/${p.id}`)}
                />
              ))}
            </div>
          )}

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setPage}
            disabled={isLoading}
          />
        </>
      )}

      {/* ── Split CTA ── */}
      {can(PERMISSIONS.CREATE_PURCHASE) && (
        <div className="fixed bottom-20 right-4 z-40 flex flex-col items-end gap-2">
          <button
            onClick={() => navigate('/purchases/orders/new')}
            className="flex items-center gap-2 h-11 px-4 rounded-full bg-white text-primary border border-primary shadow-md text-sm font-semibold active:scale-95 transition-transform"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
            </svg>
            {t('purchases.newOrder')}
          </button>
          <button
            onClick={() => navigate('/purchases/new')}
            className="flex items-center gap-2 h-14 px-5 rounded-full bg-primary text-white shadow-lg text-sm font-semibold active:scale-95 transition-transform"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            {t('purchases.receiveStock')}
          </button>
        </div>
      )}
    </div>
  );
}
