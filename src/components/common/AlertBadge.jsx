const badgeStyles = {
  H: 'bg-schedule-h text-white',
  H1: 'bg-schedule-h1 text-white',
  X: 'bg-schedule-x text-white',
};

export default function AlertBadge({ scheduleType }) {
  if (!scheduleType || scheduleType === 'NONE') return null;

  return (
    <span
      className={`inline-flex items-center text-[10px] font-bold px-1.5 py-0.5 rounded ${
        badgeStyles[scheduleType] || ''
      }`}
    >
      [{scheduleType}]
    </span>
  );
}
