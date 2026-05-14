import AlertBadge from '@/components/common/AlertBadge';
import ExpiryBadge from './ExpiryBadge';
import MedicineStockBadge from './MedicineStockBadge';
import { formatCurrency } from '@/utils/money';

export default function MedicineCard({ medicine, onClick }) {
  return (
    <button
      onClick={onClick}
      className="card p-3 w-full text-left flex flex-col gap-1.5 active:bg-neutral-surface/80"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold text-neutral-text truncate">
              {medicine.name}
            </span>
            <AlertBadge scheduleType={medicine.schedule_type} />
          </div>
          {medicine.generic_name && (
            <p className="text-xs text-neutral-muted truncate">{medicine.generic_name}</p>
          )}
        </div>
        <MedicineStockBadge stock={medicine.total_stock} unit={medicine.unit} />
      </div>

      <div className="flex items-center justify-between text-xs text-neutral-muted">
        <span>{medicine.manufacturer || '-'}</span>
        <div className="flex items-center gap-2">
          {medicine.nearest_expiry && <ExpiryBadge expiryDate={medicine.nearest_expiry} />}
          {medicine.active_batches > 0 && (
            <span className="text-neutral-muted">
              {medicine.active_batches} batch{medicine.active_batches !== 1 ? 'es' : ''}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
