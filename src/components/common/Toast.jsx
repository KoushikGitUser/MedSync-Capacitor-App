const typeStyles = {
  success: 'bg-success text-white',
  warning: 'bg-warning text-white',
  error: 'bg-danger text-white',
};

export default function Toast({ message, type = 'success', onDismiss }) {
  return (
    <div
      className={`pointer-events-auto w-full max-w-sm rounded-lg px-4 py-3 shadow-lg flex items-center justify-between gap-2 ${typeStyles[type] || typeStyles.success}`}
    >
      <span className="text-sm font-medium">{message}</span>
      {type === 'error' && (
        <button
          onClick={onDismiss}
          className="text-white/80 hover:text-white text-lg font-bold leading-none flex-shrink-0 min-w-touch min-h-[32px] flex items-center justify-center"
        >
          &times;
        </button>
      )}
    </div>
  );
}
