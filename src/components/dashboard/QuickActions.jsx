import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import usePharmacyStore from '@/stores/pharmacyStore';

const REPORTS_ACTION = {
  key: 'reports',
  labelKey: 'dashboard.reports',
  path: '/reports',
  icon: (
    <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  ),
  color: 'text-purple-600 bg-purple-100',
};

const RETAILER_ACTIONS = [
  {
    key: 'newBill',
    labelKey: 'dashboard.newBill',
    path: '/pos',
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
      </svg>
    ),
    color: 'text-primary bg-primary/10',
  },
  {
    key: 'purchaseEntry',
    labelKey: 'dashboard.purchaseEntry',
    path: '/purchases/new',
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
      </svg>
    ),
    color: 'text-success bg-success/10',
  },
  {
    key: 'searchMedicine',
    labelKey: 'dashboard.searchMedicine',
    path: '/medicines',
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
    ),
    color: 'text-warning bg-warning/10',
  },
  REPORTS_ACTION,
];

const WHOLESALER_ACTIONS = [
  {
    key: 'newInvoice',
    labelKey: 'dashboard.newInvoice',
    path: '/wholesale/invoices/new',
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    ),
    color: 'text-primary bg-primary/10',
  },
  {
    key: 'newOrder',
    labelKey: 'dashboard.newOrder',
    path: '/wholesale/orders/new',
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
      </svg>
    ),
    color: 'text-success bg-success/10',
  },
  {
    key: 'outstanding',
    labelKey: 'dashboard.outstanding',
    path: '/wholesale/outstanding',
    icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    color: 'text-warning bg-warning/10',
  },
  REPORTS_ACTION,
];

export default function QuickActions() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const entityType = usePharmacyStore((s) => s.pharmacy?.entity_type || 'retailer');
  const actions = entityType === 'wholesaler' ? WHOLESALER_ACTIONS : RETAILER_ACTIONS;

  return (
    <div>
      <h2 className="text-sm font-semibold text-neutral-text mb-2">{t('dashboard.quickActions')}</h2>
      <div className="grid grid-cols-2 gap-2">
        {actions.map((action) => (
          <button
            key={action.key}
            onClick={() => navigate(action.path)}
            className="card p-3 flex flex-col items-center gap-2 active:bg-neutral-surface/80"
          >
            <div className={`w-10 h-10 rounded-full flex items-center justify-center ${action.color}`}>
              {action.icon}
            </div>
            <span className="text-xs text-neutral-text font-medium text-center leading-tight">
              {t(action.labelKey)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
