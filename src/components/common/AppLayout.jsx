import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import AppHeader from './AppHeader';
import BottomNav from './BottomNav';
import SidebarNav from './SidebarNav';
import ErrorBoundary from './ErrorBoundary';
import PageBreadcrumb from './PageBreadcrumb';
import { useSubscription } from '@/contexts/SubscriptionContext';

const DISMISS_KEY = 'medsync_sub_warn_dismissed';

function ExpiryBanner({ days }) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      const stored = localStorage.getItem(DISMISS_KEY);
      if (!stored) return false;
      const { date } = JSON.parse(stored);
      const today = new Date().toISOString().slice(0, 10);
      return date === today;
    } catch { return false; }
  });

  if (dismissed) return null;

  const isUrgent = days <= 7;
  const bannerClass = isUrgent
    ? 'bg-red-50 border-red-200 text-red-800'
    : 'bg-amber-50 border-amber-200 text-amber-800';
  const iconClass = isUrgent ? 'text-red-500' : 'text-amber-500';
  const message = isUrgent
    ? `Subscription expires in ${days} day${days === 1 ? '' : 's'}! Contact your administrator to renew.`
    : `Your subscription expires in ${days} days. Contact your administrator to renew.`;

  function dismiss() {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem(DISMISS_KEY, JSON.stringify({ date: today }));
    setDismissed(true);
  }

  return (
    <div className={`flex items-center gap-2 px-4 py-2 text-sm border-b ${bannerClass}`}>
      <span className={iconClass}>⚠</span>
      <span className="flex-1">{message}</span>
      <button
        onClick={dismiss}
        className={`ml-2 text-xs font-medium opacity-60 hover:opacity-100 ${iconClass}`}
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  );
}

export default function AppLayout() {
  const sub = useSubscription();
  const showBanner = sub?.expiryWarningDays !== null && sub?.expiryWarningDays !== undefined && sub.expiryWarningDays >= 1;

  return (
    <div className="flex flex-col h-full bg-neutral-bg">
      <AppHeader />
      {showBanner && <ExpiryBanner days={sub.expiryWarningDays} />}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <SidebarNav />
        <main className="flex-1 overflow-y-auto md:pb-0" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 4rem)' }}>
          <PageBreadcrumb />
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
