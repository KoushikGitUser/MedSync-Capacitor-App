import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import deliveryService from '@/services/delivery.service';
import { useViewPreference } from '@/hooks/useViewPreference';
import { formatDate } from '@/utils/date';
import ViewToggle from '@/components/common/ViewToggle';

const STATUSES = ['all', 'dispatched', 'delivered', 'returned'];

const STATUS_DOT = {
  dispatched: 'bg-blue-500',
  delivered: 'bg-green-500',
  returned: 'bg-red-500',
};

function StatusBadge({ status }) {
  const colors = {
    dispatched: 'bg-blue-100 text-blue-700',
    delivered: 'bg-green-100 text-green-700',
    returned: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${colors[status] || 'bg-neutral-100 text-neutral-600'}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function DeliveryTableRow({ delivery, onClick }) {
  const date = delivery.dispatch_date ? formatDate(delivery.dispatch_date) : '—';
  const dotClass = STATUS_DOT[delivery.status] || 'bg-neutral-400';
  return (
    <button
      onClick={onClick}
      className="flex items-center w-full px-3 py-2.5 gap-2 text-left active:bg-neutral-surface/60"
    >
      <span className="flex-1 min-w-0 text-xs font-medium text-neutral-text truncate">
        {delivery.party_name}
      </span>
      <span className="text-xs text-neutral-muted w-20 shrink-0 truncate">
        {delivery.challan_no}
      </span>
      <span className="text-xs text-neutral-muted w-20 shrink-0">{date}</span>
      <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
    </button>
  );
}

export default function DeliveryListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [view, setView] = useViewPreference('wholesale-deliveries');

  const [deliveries, setDeliveries] = useState([]);
  const [activeStatus, setActiveStatus] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  const load = useCallback(async (status, page) => {
    setIsLoading(true);
    try {
      const result = await deliveryService.searchDeliveries({ status, page });
      setDeliveries(result.deliveries || []);
      setTotalPages(Math.ceil((result.totalCount || 0) / 20) || 1);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { load(activeStatus, currentPage); }, [activeStatus, currentPage, load]);

  return (
    <div className="p-4 pb-24">
      <BackButton className="mb-3" />

      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-neutral-text">{t('wholesale.deliveries')}</h1>
        <ViewToggle view={view} onToggle={setView} />
      </div>

      <div className="flex gap-2 mb-4 overflow-x-auto">
        {STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => { setActiveStatus(s); setCurrentPage(1); }}
            className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              activeStatus === s ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-muted'
            }`}
          >
            {s === 'all' ? t('wholesale.filters.all') : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="text-center py-8 text-neutral-muted text-sm">{t('common.loading')}</div>
      ) : deliveries.length === 0 ? (
        <div className="text-center py-12 text-neutral-muted">
          <div className="text-4xl mb-3">🚚</div>
          <p className="text-sm">{t('common.noData')}</p>
        </div>
      ) : view === 'table' ? (
        <div className="card overflow-hidden divide-y divide-neutral-border/30">
          <div className="flex items-center px-3 py-1.5 bg-neutral-surface/60 border-b border-neutral-border/50">
            <span className="flex-1 text-[10px] font-semibold uppercase tracking-wide text-neutral-muted">Party</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20">Challan</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-muted w-20">Date</span>
            <span className="w-2 shrink-0" />
          </div>
          {deliveries.map((d) => (
            <DeliveryTableRow
              key={d.id}
              delivery={d}
              onClick={() => navigate(`/wholesale/deliveries/${d.id}`)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {deliveries.map((d) => (
            <button
              key={d.id}
              onClick={() => navigate(`/wholesale/deliveries/${d.id}`)}
              className="card p-3 text-left w-full"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-semibold text-neutral-text">{d.challan_no}</span>
                <StatusBadge status={d.status} />
              </div>
              <p className="text-sm text-neutral-text">{d.party_name}</p>
              <div className="flex gap-3 text-xs text-neutral-muted mt-0.5">
                <span>Invoice: {d.local_invoice_no}</span>
                <span>{formatDate(d.dispatch_date)}</span>
                {d.vehicle_no && <span>Vehicle: {d.vehicle_no}</span>}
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
