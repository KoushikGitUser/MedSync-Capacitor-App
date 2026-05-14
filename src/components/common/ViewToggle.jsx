export default function ViewToggle({ view, onToggle }) {
  return (
    <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-neutral-surface border border-neutral-border">
      {/* Card / list view */}
      <button
        onClick={() => onToggle('card')}
        aria-label="Card view"
        className={`p-1.5 rounded-md transition-colors ${
          view === 'card'
            ? 'bg-primary/10 text-primary ring-1 ring-primary/30'
            : 'text-neutral-muted hover:text-neutral-text'
        }`}
      >
        <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none">
          <rect x="1" y="2" width="14" height="3" rx="1" fill="currentColor" opacity=".35" />
          <rect x="1" y="6.5" width="14" height="3" rx="1" fill="currentColor" opacity=".6" />
          <rect x="1" y="11" width="14" height="3" rx="1" fill="currentColor" />
        </svg>
      </button>

      {/* Table / compact row view */}
      <button
        onClick={() => onToggle('table')}
        aria-label="Table view"
        className={`p-1.5 rounded-md transition-colors ${
          view === 'table'
            ? 'bg-primary/10 text-primary ring-1 ring-primary/30'
            : 'text-neutral-muted hover:text-neutral-text'
        }`}
      >
        <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none">
          <rect x="1" y="1" width="14" height="2.5" rx="0.5" fill="currentColor" opacity=".4" />
          <rect x="1" y="4.75" width="6" height="2.5" rx="0.5" fill="currentColor" opacity=".7" />
          <rect x="9" y="4.75" width="6" height="2.5" rx="0.5" fill="currentColor" opacity=".7" />
          <rect x="1" y="8.5" width="6" height="2.5" rx="0.5" fill="currentColor" />
          <rect x="9" y="8.5" width="6" height="2.5" rx="0.5" fill="currentColor" />
          <rect x="1" y="12.25" width="6" height="2.5" rx="0.5" fill="currentColor" opacity=".6" />
          <rect x="9" y="12.25" width="6" height="2.5" rx="0.5" fill="currentColor" opacity=".6" />
        </svg>
      </button>
    </div>
  );
}
