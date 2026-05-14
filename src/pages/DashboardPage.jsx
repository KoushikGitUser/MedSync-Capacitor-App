import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuthStore from '@/stores/authStore';
import usePharmacyStore from '@/stores/pharmacyStore';
import useDashboard from '@/hooks/useDashboard';
import useWholesaleDashboard from '@/hooks/useWholesaleDashboard';
import useDashboardPrefs from '@/hooks/useDashboardPrefs';
import SaleSummaryCard from '@/components/dashboard/SaleSummaryCard';
import AlertsRow from '@/components/dashboard/AlertsRow';
import DeltaBadge from '@/components/dashboard/DeltaBadge';
import AgingBarsChart from '@/components/dashboard/AgingBarsChart';
import CollectionsChart from '@/components/dashboard/CollectionsChart';
import SalesmanPerformanceChart from '@/components/dashboard/SalesmanPerformanceChart';
import PartyTrendChart from '@/components/dashboard/PartyTrendChart';
import BillCard from '@/components/pos/BillCard';
import EmptyState from '@/components/common/EmptyState';
import { formatCurrency } from '@/utils/money';
import { formatDate } from '@/utils/date';
import b2bService from '@/services/b2b.service';

function B2BInvoiceCard({ supplierName, invoiceNo, amount, date, onTap, onApprove }) {
  const [isApproving, setIsApproving] = useState(false);

  const handleApprove = async (e) => {
    e.stopPropagation();
    setIsApproving(true);
    try {
      await onApprove();
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <div className="card overflow-hidden border-l-4 border-l-primary">
      <button
        onClick={onTap}
        className="w-full p-3 flex items-center gap-3 active:bg-neutral-bg/50 transition-colors text-left"
      >
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <svg className="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-neutral-text">
            New Invoice from {supplierName}
          </p>
          <p className="text-[10px] text-neutral-muted mt-0.5">
            {invoiceNo ? `#${invoiceNo} · ` : ''}{formatCurrency(amount)} · {formatDate(date)}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0 text-primary">
          <span className="text-[10px] font-medium">Review</span>
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </div>
      </button>
      <div className="flex border-t border-neutral-border/50">
        <button
          onClick={onTap}
          className="flex-1 py-2 text-[11px] font-medium text-neutral-muted border-r border-neutral-border/50"
        >
          View Details
        </button>
        <button
          onClick={handleApprove}
          disabled={isApproving}
          className="flex-1 py-2 text-[11px] font-semibold text-success disabled:opacity-50"
        >
          {isApproving ? 'Creating GRN...' : 'Approve & Create GRN'}
        </button>
      </div>
    </div>
  );
}

function useComparisonLabel() {
  const { t } = useTranslation();
  return t('dashboard.vsYesterday');
}

function WholesaleDashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { stats, agingBuckets, collectionsData, salesmanData, partyTrend, alertCounts, isLoading } = useWholesaleDashboard();
  const { showCharts } = useDashboardPrefs();
  const comparisonLabel = useComparisonLabel();

  return (
    <div className="p-4 pb-24 flex flex-col gap-4">
      {user?.name && (
        <p className="text-sm text-neutral-muted">
          {t('dashboard.welcome', { name: user.name })}
        </p>
      )}

      {/* Collections vs Invoicing */}
      {showCharts && <CollectionsChart data={collectionsData} />}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="card p-3">
          <p className="text-[10px] text-neutral-muted uppercase tracking-wide">{t('wholesale.totalOutstanding')}</p>
          <p className={`text-lg font-bold font-mono mt-0.5 ${stats.totalOutstanding > 0 ? 'text-danger' : 'text-neutral-text'}`}>
            {isLoading ? '—' : formatCurrency(stats.totalOutstanding)}
          </p>
          {!isLoading && (() => {
            const total = agingBuckets.d0_30 + agingBuckets.d31_60 + agingBuckets.d61_90 + agingBuckets.d90plus;
            const overdue = agingBuckets.d61_90 + agingBuckets.d90plus;
            const pct = total > 0 ? Math.round((overdue / total) * 100) : 0;
            return pct > 30 ? (
              <p className="text-[10px] text-danger font-medium mt-0.5">⚠ {pct}% {t('dashboard.overdueWarning')}</p>
            ) : null;
          })()}
        </div>
        <div className="card p-3">
          <p className="text-[10px] text-neutral-muted uppercase tracking-wide">{t('wholesale.todayInvoices')}</p>
          <p className="text-lg font-bold font-mono text-primary mt-0.5">
            {isLoading ? '—' : stats.todayInvoiceCount}
          </p>
          <p className="text-[10px] text-neutral-muted">{isLoading ? '' : formatCurrency(stats.todayInvoiceTotal)}</p>
          {!isLoading && (
            <div className="mt-1">
              <DeltaBadge today={stats.todayInvoiceTotal} yesterday={stats.yesterdayInvoiceTotal} periodLabel={comparisonLabel} />
            </div>
          )}
        </div>
      </div>

      {/* Pending Orders card — full width */}
      <div className="card p-3">
        <p className="text-[10px] text-neutral-muted uppercase tracking-wide">{t('dashboard.pendingOrders')}</p>
        <p className="text-lg font-bold font-mono text-neutral-text mt-0.5">
          {isLoading ? '—' : stats.pendingOrderCount}
        </p>
        {!isLoading && stats.pendingOrderCount > 0 && (
          <p className="text-[10px] text-neutral-muted">{formatCurrency(stats.pendingOrderTotal)}</p>
        )}
      </div>

      {/* Outstanding Aging */}
      <AgingBarsChart buckets={agingBuckets} />

      {/* Alerts */}
      <AlertsRow alertCounts={alertCounts} />

      {/* Quick Actions */}
      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={() => navigate('/wholesale/invoices/new')}
          className="btn-primary text-sm py-3"
        >
          + {t('wholesale.newInvoice')}
        </button>
        <button
          onClick={() => navigate('/wholesale/parties')}
          className="flex-1 px-4 py-3 border border-primary rounded-lg text-sm font-medium text-primary bg-white"
        >
          {t('wholesale.parties')}
        </button>
        <button
          onClick={() => navigate('/wholesale/orders')}
          className="px-4 py-3 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text bg-white"
        >
          {t('wholesale.orders')}
        </button>
        <button
          onClick={() => navigate('/wholesale/outstanding')}
          className="px-4 py-3 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text bg-white"
        >
          {t('wholesale.outstanding')}
        </button>
        <button
          onClick={() => navigate('/purchases')}
          className="px-4 py-3 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text bg-white"
        >
          {t('nav.purchases')}
        </button>
        <button
          onClick={() => navigate('/inventory')}
          className="px-4 py-3 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text bg-white"
        >
          {t('nav.inventory')}
        </button>
        <button
          onClick={() => navigate('/reports')}
          className="px-4 py-3 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text bg-white"
        >
          Reports
        </button>
        <button
          onClick={() => navigate('/wholesale/deliveries')}
          className="px-4 py-3 border border-neutral-border rounded-lg text-sm font-medium text-neutral-text bg-white"
        >
          {t('wholesale.deliveries')}
        </button>
      </div>

      {/* Top Debtors */}
      {stats.topDebtors.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-neutral-text mb-2">{t('wholesale.topDebtors')}</h2>
          <div className="card overflow-hidden">
            {stats.topDebtors.map((party, idx) => {
              const overdueAmt = (party.bucket_61_90 || 0) + (party.bucket_90_plus || 0);
              const total = party.outstanding_amount || 0;
              const isRed = total > 0 && overdueAmt / total > 0.5;
              const isOrange = !isRed && total > 0 && overdueAmt / total > 0.2;
              const dotColor = isRed ? 'bg-danger' : isOrange ? 'bg-warning' : 'bg-success';
              return (
                <div
                  key={party.id}
                  className={`flex items-center px-3 py-2.5 ${idx < stats.topDebtors.length - 1 ? 'border-b border-neutral-border/50' : ''}`}
                >
                  <button
                    onClick={() => navigate(`/wholesale/parties/${party.id}`)}
                    className="flex-1 flex items-center gap-2 text-left min-w-0"
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-neutral-text truncate">{party.name}</p>
                      {party.phone && <p className="text-[10px] text-neutral-muted">{party.phone}</p>}
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <p className="text-xs font-bold font-mono text-danger">{formatCurrency(party.outstanding_amount)}</p>
                    {party.phone && (
                      <a
                        href={`tel:${party.phone}`}
                        onClick={(e) => e.stopPropagation()}
                        className="p-1.5 rounded-lg bg-success/10 text-success"
                        aria-label={`Call ${party.name}`}
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                        </svg>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Salesman Performance */}
      {showCharts && <SalesmanPerformanceChart data={salesmanData} />}

      {/* Party-wise Sales Trend */}
      {showCharts && <PartyTrendChart trend={partyTrend} />}
    </div>
  );
}

function RetailDashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { summary, yesterdaySummary, weeklyData, alertCounts, top3LowStock, top3Expiring, recentBills, isLoading } = useDashboard();
  const comparisonLabel = useComparisonLabel();

  const [pendingB2B, setPendingB2B] = useState([]);
  useEffect(() => {
    b2bService.getPendingIncoming().then(setPendingB2B).catch(() => {});
  }, []);

  return (
    <div className="p-4 pb-24 flex flex-col gap-4">
      {user?.name && (
        <p className="text-sm text-neutral-muted">
          {t('dashboard.welcome', { name: user.name })}
        </p>
      )}

      {/* B2B Incoming Invoice Cards */}
      {pendingB2B.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-neutral-muted uppercase tracking-wide">
            Incoming Invoices ({pendingB2B.length})
          </p>
          {pendingB2B.map((txn) => (
            <B2BInvoiceCard
              key={txn.id}
              supplierName={txn.source_pharmacy_name}
              invoiceNo={txn.source_ref_no}
              amount={txn.total_amount}
              date={txn.transaction_date}
              onTap={() => navigate(`/b2b/transactions/${txn.id}`)}
              onApprove={async () => {
                await b2bService.approveIncoming(txn.id);
                setPendingB2B((prev) => prev.filter((t) => t.id !== txn.id));
              }}
            />
          ))}
        </div>
      )}

      {/* Primary CTA — New Bill */}
      <button
        onClick={() => navigate('/pos')}
        className="w-full py-4 rounded-xl bg-primary text-white text-lg font-bold shadow-md active:scale-[0.98] transition-transform"
      >
        + {t('dashboard.newBill')}
      </button>

      {/* Quick Access */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Medicines', path: '/medicines',
            icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg> },
          { label: t('nav.purchases'), path: '/purchases',
            icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg> },
          { label: 'Bills', path: '/bills',
            icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" /></svg> },
          { label: t('nav.inventory'), path: '/inventory',
            icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg> },
          { label: 'Adjust Stock', path: '/inventory/adjust',
            icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> },
          { label: 'Suppliers', path: '/suppliers',
            icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg> },
          { label: 'Reports', path: '/reports',
            icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg> },
          { label: 'Customers', path: '/customers',
            icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" /></svg> },
          { label: 'New Order', path: '/purchases/orders/new',
            icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg> },
        ].map(({ label, path, icon }) => (
          <button
            key={path}
            onClick={() => navigate(path)}
            className="card flex flex-col items-center justify-center gap-1.5 py-3 active:scale-95 transition-transform"
          >
            <span className="text-primary">{icon}</span>
            <span className="text-[10px] font-medium text-neutral-text">{label}</span>
          </button>
        ))}
      </div>

      <SaleSummaryCard
        summary={summary}
        yesterdaySummary={yesterdaySummary}
        weeklyData={weeklyData}
        monthlySales={[]}
        chartPeriod="week"
        comparisonLabel={comparisonLabel}
        isLoading={isLoading}
      />
      <AlertsRow alertCounts={alertCounts} top3LowStock={top3LowStock} top3Expiring={top3Expiring} />

      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-neutral-text">{t('dashboard.recentBills')}</h2>
          <button onClick={() => navigate('/bills')} className="text-xs text-primary font-medium">
            {t('dashboard.viewAll')}
          </button>
        </div>

        {isLoading ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card p-3 animate-pulse">
                <div className="flex justify-between mb-2">
                  <div className="h-3 bg-neutral-surface rounded w-32" />
                  <div className="h-3 bg-neutral-surface rounded w-16" />
                </div>
                <div className="h-3 bg-neutral-surface rounded w-24" />
              </div>
            ))}
          </div>
        ) : recentBills.length > 0 ? (
          <div className="flex flex-col gap-2">
            {recentBills.map((bill) => (
              <BillCard key={bill.id} bill={bill} onClick={() => navigate(`/bills/${bill.id}`)} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={
              <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
              </svg>
            }
            title={t('dashboard.noBillsToday')}
            action={{ label: t('dashboard.newBill'), onClick: () => navigate('/pos') }}
          />
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const pharmacy = usePharmacyStore((s) => s.pharmacy);
  if (pharmacy?.entity_type === 'wholesaler') return <WholesaleDashboard />;
  return <RetailDashboard />;
}
