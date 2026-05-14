import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import BackButton from '@/components/common/BackButton';
import useToast from '@/hooks/useToast';
import deliveryService from '@/services/delivery.service';
import { formatDate } from '@/utils/date';

function InfoRow({ label, value }) {
  if (!value) return null;
  return (
    <div className="flex justify-between py-1.5 border-b border-neutral-border/50 last:border-0">
      <span className="text-xs text-neutral-muted">{label}</span>
      <span className="text-xs font-medium text-neutral-text">{value}</span>
    </div>
  );
}

function StatusBadge({ status }) {
  const colors = {
    dispatched: 'bg-blue-100 text-blue-700',
    delivered: 'bg-green-100 text-green-700',
    returned: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${colors[status] || 'bg-neutral-100 text-neutral-600'}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export default function DeliveryDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [delivery, setDelivery] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    deliveryService.getDeliveryById(id).then((d) => {
      setDelivery(d);
      setIsLoading(false);
    });
  }, [id]);

  const handleMarkDelivered = async () => {
    try {
      await deliveryService.markDelivered(id);
      setDelivery((prev) => ({ ...prev, status: 'delivered', delivered_at: new Date().toISOString() }));
      showToast({ message: t('wholesale.markedDelivered'), type: 'success' });
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  const handleMarkReturned = async () => {
    if (!window.confirm('Mark as returned?')) return;
    try {
      await deliveryService.markReturned(id);
      setDelivery((prev) => ({ ...prev, status: 'returned' }));
      showToast({ message: t('wholesale.markedReturned'), type: 'success' });
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    }
  };

  if (isLoading) return <div className="p-4 text-neutral-muted text-sm">{t('common.loading')}</div>;
  if (!delivery) return <div className="p-4 text-neutral-muted text-sm">{t('common.noData')}</div>;

  return (
    <div className="p-4 pb-24">
      <BackButton className="mb-3" />

      {/* Header */}
      <div className="card p-4 mb-4">
        <div className="flex items-start justify-between mb-2">
          <div>
            <h1 className="text-base font-bold text-neutral-text">{delivery.challan_no}</h1>
            <p className="text-xs text-neutral-muted">{formatDate(delivery.dispatch_date)}</p>
          </div>
          <StatusBadge status={delivery.status} />
        </div>
        {delivery.party_name && <p className="text-sm font-semibold text-neutral-text">{delivery.party_name}</p>}
        {delivery.local_invoice_no && (
          <button
            onClick={() => navigate(`/wholesale/invoices/${delivery.invoice_id}`)}
            className="text-xs text-primary mt-0.5"
          >
            Invoice: {delivery.local_invoice_no}
          </button>
        )}
      </div>

      {/* Challan Details */}
      <div className="card p-3 mb-4">
        <h2 className="text-sm font-semibold text-neutral-text mb-2">Challan Details</h2>

        {/* Own Vehicle */}
        {(!delivery.dispatch_mode || delivery.dispatch_mode === 'own_vehicle') && (
          <>
            <InfoRow label={t('wholesale.vehicleNo')} value={delivery.vehicle_no} />
            <InfoRow label={t('wholesale.driverName')} value={delivery.driver_name} />
            <InfoRow label={t('wholesale.lrNo')} value={delivery.lr_no} />
          </>
        )}

        {/* Courier */}
        {delivery.dispatch_mode === 'courier' && (
          <>
            <InfoRow label={t('wholesale.courierName')} value={delivery.courier_name} />
            <InfoRow label={t('wholesale.trackingNo')} value={delivery.tracking_no} />
            {delivery.expected_delivery && <InfoRow label={t('wholesale.expectedDelivery')} value={formatDate(delivery.expected_delivery)} />}
          </>
        )}

        {/* Self Pickup */}
        {delivery.dispatch_mode === 'self_pickup' && (
          <>
            <InfoRow label={t('wholesale.contactPerson')} value={delivery.contact_person} />
          </>
        )}

        <InfoRow label={t('wholesale.dispatchDate')} value={formatDate(delivery.dispatch_date)} />
        {delivery.delivered_at && (
          <InfoRow
            label={delivery.dispatch_mode === 'self_pickup' ? t('wholesale.pickedUpAt') : t('wholesale.deliveredAt')}
            value={formatDate(delivery.delivered_at)}
          />
        )}
        {delivery.notes && <InfoRow label="Notes" value={delivery.notes} />}
      </div>

      {/* Actions */}
      {delivery.status === 'dispatched' && (
        <div className="flex gap-3">
          <button onClick={handleMarkDelivered} className="btn-primary flex-1 text-sm">
            {delivery.dispatch_mode === 'self_pickup' ? t('wholesale.markPickedUp') : t('wholesale.markDelivered')}
          </button>
          {delivery.dispatch_mode !== 'self_pickup' && (
            <button onClick={handleMarkReturned} className="btn-danger text-sm px-4">
              {t('wholesale.markReturned')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
