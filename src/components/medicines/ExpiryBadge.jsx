import { daysUntilExpiry, formatExpiry } from '@/utils/date';

export default function ExpiryBadge({ expiryDate }) {
  if (!expiryDate) return null;

  const days = daysUntilExpiry(expiryDate);

  let colorClass = 'bg-success/10 text-success';
  let label = formatExpiry(expiryDate);

  if (days < 0) {
    colorClass = 'bg-danger/10 text-danger';
    label = 'Expired';
  } else if (days <= 30) {
    colorClass = 'bg-danger/10 text-danger';
    label = `${days}d`;
  } else if (days <= 90) {
    colorClass = 'bg-warning/10 text-warning';
    label = `${days}d`;
  }

  return (
    <span className={`inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded ${colorClass}`}>
      {label}
    </span>
  );
}
