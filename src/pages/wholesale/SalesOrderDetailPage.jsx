import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import orderService from '@/services/order.service';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';

function StatusBadge({ status }) {
  const colors = {
    draft: 'bg-neutral-100 text-neutral-600',
    confirmed: 'bg-blue-100 text-blue-700',
    partially_invoiced: 'bg-amber-100 text-amber-700',
    invoiced: 'bg-green-100 text-green-700',
    cancelled: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${colors[status] || colors.draft}`}>
      {status.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
    </span>
  );
}

export default function SalesOrderDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    orderService.getOrderDetail(id).then((result) => {
      if (result) {
        setOrder(result.order);
        setItems(result.items);
      }
      setIsLoading(false);
    }).catch((err) => {
      console.error('[SalesOrderDetailPage] load:', err);
      setIsLoading(false);
      showToast({ message: t('toast.loadFailed'), type: 'error' });
    });
  }, [id]);

  const handleCancel = async () => {
    const hasInvoiced = items.some((i) => (i.invoiced_qty || 0) > 0);
    const msg = hasInvoiced
      ? t('wholesale.cancelOrderPartialWarning')
      : t('wholesale.cancelOrderConfirm');
    if (!window.confirm(msg)) return;
    try {
      await orderService.cancelOrder(id);
      setOrder((prev) => ({ ...prev, status: 'cancelled' }));
      showToast({ message: t('wholesale.orderCancelled'), type: 'success' });
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  const handleConvertToInvoice = () => {
    // Pre-fill invoice form with unfulfilled items
    const pendingItems = items.filter((i) => (i.invoiced_qty || 0) < i.qty);
    navigate('/wholesale/invoices/new', {
      state: {
        fromOrder: id,
        partyId: order.party_id,
        partyName: order.party_name,
        partyState: order.party_state,
        pendingItems,
      },
    });
  };

  if (isLoading) {
    return <div className="p-4 text-neutral-muted text-sm">{t('common.loading')}</div>;
  }

  if (!order) {
    return <div className="p-4 text-neutral-muted text-sm">{t('common.noData')}</div>;
  }

  const pendingItems = items.filter((i) => (i.invoiced_qty || 0) < i.qty);
  const canInvoice = order.status !== 'invoiced' && order.status !== 'cancelled' && pendingItems.length > 0;

  return (
    <div className="p-4 pb-24">
      <BackButton className="mb-3" />

      {/* Header */}
      <div className="card p-4 mb-4">
        <div className="flex items-start justify-between mb-2">
          <div>
            <h1 className="text-base font-bold text-neutral-text">{order.order_no}</h1>
            <p className="text-xs text-neutral-muted">{formatDate(order.order_date)}</p>
          </div>
          <StatusBadge status={order.status} />
        </div>
        <div className="border-t border-neutral-border/50 pt-2">
          <p className="text-sm font-semibold text-neutral-text">{order.party_name}</p>
          {order.expected_delivery && (
            <p className="text-xs text-neutral-muted mt-0.5">Expected: {formatDate(order.expected_delivery)}</p>
          )}
          {order.notes && <p className="text-xs text-neutral-muted mt-0.5">{order.notes}</p>}
        </div>
      </div>

      {/* Items */}
      <div className="card p-3 mb-4">
        <h2 className="text-sm font-semibold text-neutral-text mb-2">Items ({items.length})</h2>
        <div className="flex flex-col gap-2">
          {items.map((item) => (
            <div key={item.id} className="border-b border-neutral-border/50 pb-2 last:border-0 last:pb-0">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-neutral-text">{item.medicine_name}</p>
                <p className="text-xs font-mono font-semibold">{formatCurrency(item.total_amount)}</p>
              </div>
              <div className="flex gap-3 text-[10px] text-neutral-muted mt-0.5">
                <span>Ordered: {item.qty}</span>
                <span>Invoiced: {item.invoiced_qty || 0}</span>
                <span>Pending: {item.qty - (item.invoiced_qty || 0)}</span>
                {item.selling_rate > 0 && <span>Rate: {formatCurrency(item.selling_rate)}</span>}
              </div>
            </div>
          ))}
        </div>
        <div className="flex justify-between pt-2 mt-2 border-t border-neutral-border/50 font-semibold">
          <span className="text-sm text-neutral-text">{t('wholesale.grandTotal')}</span>
          <span className="text-sm font-mono text-neutral-text">{formatCurrency(order.total_amount)}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        {canInvoice && (
          <button onClick={handleConvertToInvoice} className="btn-primary flex-1 text-sm">
            {t('wholesale.convertToInvoice')}
          </button>
        )}
        {order.status !== 'cancelled' && order.status !== 'invoiced' && (
          <button onClick={handleCancel} className="btn-danger text-sm px-4">
            {t('common.cancel')}
          </button>
        )}
      </div>
    </div>
  );
}
