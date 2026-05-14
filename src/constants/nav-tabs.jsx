// Shared navigation tab definitions used by BottomNav and SidebarNav

function HomeIcon({ className = 'w-6 h-6' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-4 0a1 1 0 01-1-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 01-1 1" />
    </svg>
  );
}

function BillIcon({ className = 'w-6 h-6' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
    </svg>
  );
}

function BoxIcon({ className = 'w-6 h-6' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    </svg>
  );
}

function MenuIcon({ className = 'w-6 h-6' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function InvoiceIcon({ className = 'w-6 h-6' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  );
}

function PurchaseIcon({ className = 'w-6 h-6' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  );
}

export const RETAILER_TABS = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: HomeIcon, isPrimary: false },
  { to: '/pos', labelKey: 'nav.pos', icon: BillIcon, isPrimary: true },
  { to: '/purchases', labelKey: 'nav.purchases', icon: PurchaseIcon, isPrimary: false },
  { to: '/inventory', labelKey: 'nav.inventory', icon: BoxIcon, isPrimary: false },
  { to: '/settings', labelKey: 'nav.more', icon: MenuIcon, isPrimary: false },
];

export const WHOLESALER_TABS = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: HomeIcon, isPrimary: false },
  { to: '/wholesale/invoices', labelKey: 'nav.invoices', icon: InvoiceIcon, isPrimary: true },
  { to: '/inventory', labelKey: 'nav.inventory', icon: BoxIcon, isPrimary: false },
  { to: '/settings', labelKey: 'nav.more', icon: MenuIcon, isPrimary: false },
];

export const BOTH_TABS = [
  { to: '/dashboard', labelKey: 'nav.dashboard', icon: HomeIcon, isPrimary: false },
  { to: '/pos', labelKey: 'nav.pos', icon: BillIcon, isPrimary: true },
  { to: '/purchases', labelKey: 'nav.purchases', icon: PurchaseIcon, isPrimary: false },
  { to: '/wholesale/invoices', labelKey: 'nav.invoices', icon: InvoiceIcon, isPrimary: false },
  { to: '/inventory', labelKey: 'nav.inventory', icon: BoxIcon, isPrimary: false },
  { to: '/settings', labelKey: 'nav.more', icon: MenuIcon, isPrimary: false },
];

export function getTabsForEntity(entityType) {
  if (entityType === 'wholesaler') return WHOLESALER_TABS;
  if (entityType === 'both') return BOTH_TABS;
  return RETAILER_TABS;
}
