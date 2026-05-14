const STYLES = {
  A: 'bg-green-100 text-green-700',
  B: 'bg-blue-100 text-blue-700',
  C: 'bg-neutral-100 text-neutral-600',
};

export default function CategoryBadge({ category }) {
  if (!category) return null;
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${STYLES[category] || STYLES.B}`}>
      {category}
    </span>
  );
}
