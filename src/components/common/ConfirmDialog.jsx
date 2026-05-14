import { useTranslation } from 'react-i18next';

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  variant = 'default',
}) {
  const { t } = useTranslation();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onCancel} />

      {/* Dialog */}
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-sm p-6">
        {title && (
          <h2 className="text-lg font-semibold text-neutral-text mb-2">{title}</h2>
        )}
        {message && (
          <p className="text-sm text-neutral-muted mb-6">{message}</p>
        )}
        <div className="flex gap-3 justify-end">
          <button
            onClick={onCancel}
            className="btn-outline text-sm py-2 px-4"
          >
            {cancelLabel || t('common.cancel')}
          </button>
          <button
            onClick={onConfirm}
            className={`text-sm py-2 px-4 font-semibold rounded-lg min-h-touch text-white ${
              variant === 'danger' ? 'bg-danger active:bg-danger-dark' : 'bg-primary active:bg-primary-700'
            }`}
          >
            {confirmLabel || t('common.confirm')}
          </button>
        </div>
      </div>
    </div>
  );
}
