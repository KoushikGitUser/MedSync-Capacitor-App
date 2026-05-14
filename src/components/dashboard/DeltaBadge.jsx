import { useTranslation } from 'react-i18next';

export default function DeltaBadge({ today = 0, yesterday = 0, periodLabel }) {
  const { t } = useTranslation();

  const label = periodLabel || t('dashboard.vsYesterday');

  if (yesterday === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-neutral-muted">
        — {label}
      </span>
    );
  }

  const pct = ((today - yesterday) / yesterday) * 100;
  const abs = Math.abs(pct).toFixed(1);

  if (today > yesterday) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-green-600">
        ↑ {abs}% {label}
      </span>
    );
  }

  if (today < yesterday) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-danger">
        ↓ {abs}% {label}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-xs text-neutral-muted">
      — {t('dashboard.noChange')}
    </span>
  );
}
