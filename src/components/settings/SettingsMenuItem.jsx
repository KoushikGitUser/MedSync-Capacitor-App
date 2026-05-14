/**
 * Reusable tappable row for the settings hub.
 * Shows icon, label, optional subtitle, and a chevron.
 */
export default function SettingsMenuItem({ icon, label, subtitle, onClick, badge }) {
  return (
    <button
      onClick={onClick}
      className="card p-4 flex items-center gap-3 w-full text-left active:scale-[0.98] transition-transform"
    >
      <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 text-lg">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-neutral-text">{label}</p>
        {subtitle && (
          <p className="text-xs text-neutral-muted truncate mt-0.5">{subtitle}</p>
        )}
      </div>
      {badge && (
        <span className="bg-primary/10 text-primary text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0">
          {badge}
        </span>
      )}
      <svg
        className="w-4 h-4 text-neutral-muted flex-shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
      </svg>
    </button>
  );
}
