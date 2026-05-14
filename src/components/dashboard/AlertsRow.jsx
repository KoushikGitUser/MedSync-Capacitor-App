import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { formatExpiry } from '@/utils/date';

export default function AlertsRow({ alertCounts, top3LowStock = [], top3Expiring = [] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(null);

  const { lowStock = 0, expiring = 0, pendingSync = 0 } = alertCounts;
  const hasAlerts = lowStock > 0 || expiring > 0 || pendingSync > 0;

  if (!hasAlerts) return null;

  const alerts = [
    {
      key: 'expiring',
      count: expiring,
      label: t('dashboard.expiringItems'),
      color: 'bg-warning/10 text-warning border-warning/30',
      navPath: '/inventory',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      key: 'lowStock',
      count: lowStock,
      label: t('dashboard.lowStock'),
      color: 'bg-danger/10 text-danger border-danger/30',
      navPath: '/inventory',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
        </svg>
      ),
    },
    {
      key: 'pendingSync',
      count: pendingSync,
      label: t('dashboard.pendingSync'),
      color: 'bg-blue-50 text-blue-600 border-blue-200',
      navPath: '/settings/sync',
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
        </svg>
      ),
    },
  ].filter((a) => a.count > 0);

  function toggle(key) {
    if (key === 'pendingSync') {
      navigate('/settings/sync');
      return;
    }
    setExpanded((prev) => (prev === key ? null : key));
  }

  const expandedItems = expanded === 'expiring'
    ? top3Expiring.map((m) => ({
        id: m.id,
        primary: m.name,
        secondary: `expires ${formatExpiry(m.nearest_expiry || m.expiry_date)}`,
      }))
    : expanded === 'lowStock'
      ? top3LowStock.map((m) => ({
          id: m.id,
          primary: m.name,
          secondary: `${m.current_stock ?? m.total_stock ?? 0} / ${m.min_stock_qty ?? 0} units`,
        }))
      : [];

  const expandedNavPath = expanded === 'expiring' || expanded === 'lowStock' ? '/inventory' : null;

  return (
    <div>
      <h2 className="text-sm font-semibold text-neutral-text mb-2">{t('dashboard.alerts')}</h2>
      <div className="flex gap-2">
        {alerts.map((alert) => (
          <button
            key={alert.key}
            onClick={() => toggle(alert.key)}
            className={`flex-1 flex flex-col items-center gap-1 rounded-xl border p-3 transition-colors ${alert.color} ${expanded === alert.key ? 'ring-2 ring-current/30' : ''}`}
          >
            {alert.icon}
            <span className="text-lg font-bold leading-none">{alert.count}</span>
            <span className="text-[10px] text-center leading-tight">{alert.label}</span>
          </button>
        ))}
      </div>

      <div
        className={`overflow-hidden transition-all duration-200 ${expanded && expandedItems.length > 0 ? 'max-h-48 mt-2' : 'max-h-0'}`}
      >
        {expanded && expandedItems.length > 0 && (
          <div className="card p-3">
            <div className="flex flex-col gap-1.5">
              {expandedItems.map((item) => (
                <div key={item.id} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-neutral-text truncate mr-2">{item.primary}</span>
                  <span className="text-neutral-muted shrink-0">{item.secondary}</span>
                </div>
              ))}
            </div>
            {expandedNavPath && (
              <button
                onClick={() => navigate(expandedNavPath)}
                className="mt-2 text-xs text-primary font-medium w-full text-right"
              >
                {t('dashboard.viewAll')} →
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
