import { formatCurrency } from '@/utils/money';
import ExpiryBadge from './ExpiryBadge';

export default function BatchListItem({ batch, onEdit, onDelete }) {
  return (
    <div className="card p-3 flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-neutral-text">{batch.batch_no}</span>
        <ExpiryBadge expiryDate={batch.expiry_date} />
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <span className="text-neutral-muted">Qty</span>
          <p className="font-medium text-neutral-text">{batch.stock_qty}</p>
        </div>
        <div>
          <span className="text-neutral-muted">MRP</span>
          <p className="font-medium text-neutral-text">{formatCurrency(batch.mrp)}</p>
        </div>
        <div>
          <span className="text-neutral-muted">Purchase</span>
          <p className="font-medium text-neutral-text">{formatCurrency(batch.purchase_rate)}</p>
        </div>
      </div>

      {(onEdit || onDelete) && (
        <div className="flex justify-end gap-2 mt-1">
          {onEdit && (
            <button onClick={() => onEdit(batch)} className="text-xs text-primary font-medium px-2 py-1">
              Edit
            </button>
          )}
          {onDelete && (
            <button onClick={() => onDelete(batch)} className="text-xs text-danger font-medium px-2 py-1">
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}
