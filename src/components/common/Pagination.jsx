import { useTranslation } from 'react-i18next';

export default function Pagination({ currentPage, totalPages, onPageChange, disabled = false }) {
  const { t } = useTranslation();

  if (totalPages <= 1) return null;

  return (
    <div className="flex items-center justify-between py-3">
      <button
        onClick={() => onPageChange(currentPage - 1)}
        disabled={disabled || currentPage <= 1}
        className="text-xs font-medium text-primary disabled:text-neutral-muted disabled:cursor-not-allowed px-3 min-h-touch flex items-center rounded border border-neutral-border disabled:border-neutral-border/50"
      >
        {t('pagination.previous')}
      </button>
      <span className="text-xs text-neutral-muted">
        {t('pagination.page', { current: currentPage, total: totalPages })}
      </span>
      <button
        onClick={() => onPageChange(currentPage + 1)}
        disabled={disabled || currentPage >= totalPages}
        className="text-xs font-medium text-primary disabled:text-neutral-muted disabled:cursor-not-allowed px-3 min-h-touch flex items-center rounded border border-neutral-border disabled:border-neutral-border/50"
      >
        {t('pagination.next')}
      </button>
    </div>
  );
}
