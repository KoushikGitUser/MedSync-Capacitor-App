export default function EmptyState({ icon, title, message, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      {icon && <div className="text-4xl mb-4 text-neutral-muted">{icon}</div>}
      {title && (
        <h3 className="text-base font-semibold text-neutral-text mb-1">{title}</h3>
      )}
      {message && (
        <p className="text-sm text-neutral-muted mb-4">{message}</p>
      )}
      {action && (
        <button onClick={action.onClick} className="btn-primary text-sm">
          {action.label}
        </button>
      )}
    </div>
  );
}
