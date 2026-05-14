import { useLocation, Link } from 'react-router-dom';
import { buildCrumbs } from './breadcrumb-config';

/**
 * Desktop-only breadcrumb trail (hidden on mobile).
 * Rendered by AppLayout above the page content.
 *
 * e.g.  Purchases  ›  Receive Stock
 *        (link)        (plain text, current page)
 */
export default function PageBreadcrumb() {
  const { pathname } = useLocation();
  const crumbs = buildCrumbs(pathname);

  // Don't render for top-level pages (Dashboard, POS, etc.) or unknown paths
  if (crumbs.length < 2) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className="hidden md:flex items-center gap-1 px-6 py-2 bg-white border-b border-neutral-border text-xs text-neutral-muted select-none"
    >
      {crumbs.map((crumb, i) => {
        const isLast = i === crumbs.length - 1;
        return (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && (
              <svg
                className="w-3 h-3 flex-shrink-0 text-neutral-border"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            )}
            {isLast ? (
              <span className="font-medium text-neutral-text">{crumb.label}</span>
            ) : (
              <Link
                to={crumb.path}
                className="hover:text-primary transition-colors"
              >
                {crumb.label}
              </Link>
            )}
          </span>
        );
      })}
    </nav>
  );
}
