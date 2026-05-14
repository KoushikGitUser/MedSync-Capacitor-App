import { useNavigate, useLocation } from 'react-router-dom';
import { getParentLabel } from './breadcrumb-config';

/**
 * Shared back button that auto-labels itself from the breadcrumb config.
 *
 * Usage:
 *   <BackButton />                        → "← Purchases"  (auto from config)
 *   <BackButton label="Order Detail" />   → "← Order Detail" (explicit override)
 *   <BackButton to="/purchases" />        → navigate to that path instead of -1
 */
export default function BackButton({ label, to, className = '' }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const parentLabel = label || getParentLabel(pathname) || 'Back';

  const handleClick = () => {
    if (to) {
      navigate(to);
    } else {
      navigate(-1);
    }
  };

  return (
    <button
      onClick={handleClick}
      className={`flex items-center gap-1 text-sm text-primary font-medium ${className}`}
    >
      <svg
        className="w-4 h-4"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
      </svg>
      {parentLabel}
    </button>
  );
}
