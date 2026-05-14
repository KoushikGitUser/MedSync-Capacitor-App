export default function MedicineStockBadge({ stock, unit }) {
  if (stock === undefined || stock === null) return null;

  let colorClass = 'text-success';
  let label = `${stock} ${unit || ''}`;

  if (stock === 0) {
    colorClass = 'text-danger';
    label = 'Out of Stock';
  } else if (stock <= 10) {
    colorClass = 'text-warning';
  }

  return (
    <span className={`text-xs font-semibold ${colorClass}`}>
      {label}
    </span>
  );
}
