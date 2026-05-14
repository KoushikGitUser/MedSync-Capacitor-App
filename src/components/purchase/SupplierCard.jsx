import { formatCurrency } from '@/utils/money';

export default function SupplierCard({ supplier, onClick }) {
  const outstanding = supplier.outstanding_amount || 0;

  return (
    <button
      onClick={onClick}
      className="card p-3 w-full text-left flex flex-col gap-1.5 active:bg-neutral-surface/80"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <span className="text-sm font-semibold text-neutral-text truncate block">
            {supplier.name}
          </span>
          {supplier.contact_person && (
            <p className="text-xs text-neutral-muted truncate">{supplier.contact_person}</p>
          )}
        </div>
        {outstanding > 0 && (
          <span className="text-xs font-medium text-danger whitespace-nowrap">
            {formatCurrency(outstanding)}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-neutral-muted">
        <span>{supplier.phone || '-'}</span>
        <div className="flex items-center gap-2">
          {supplier.gstin && <span className="truncate max-w-[100px]">{supplier.gstin}</span>}
          <span className="bg-neutral-surface text-neutral-muted px-1.5 py-0.5 rounded text-[10px] uppercase">
            {supplier.entity_type || 'distributor'}
          </span>
        </div>
      </div>
    </button>
  );
}
