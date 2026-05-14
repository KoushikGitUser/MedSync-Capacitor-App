import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useSync from '@/hooks/useSync';
import { formatDateTime } from '@/utils/date';

function StatCard({ label, value, accent }) {
  return (
    <div className="card p-4 flex flex-col items-center text-center">
      <p className={`text-2xl font-bold ${accent || 'text-neutral-text'}`}>{value}</p>
      <p className="text-xs text-neutral-muted mt-1">{label}</p>
    </div>
  );
}

function StatusBadge({ status }) {
  const colors = {
    completed: 'bg-success/10 text-success',
    partial: 'bg-warning/10 text-warning',
    failed: 'bg-danger/10 text-danger',
    in_progress: 'bg-primary/10 text-primary',
  };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${colors[status] || 'bg-neutral-100 text-neutral-muted'}`}>
      {status}
    </span>
  );
}

export default function SyncStatusPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    pendingCount,
    failedCount,
    lastSyncAt,
    isSyncing,
    isOnline,
    apiConfigured,
    syncLogs,
    isLoadingLogs,
    triggerSync,
    retryFailed,
    clearSynced,
  } = useSync();

  const lastSyncLabel = lastSyncAt ? formatDateTime(lastSyncAt) : t('settings.neverSynced');
  const canSync = isOnline && apiConfigured && !isSyncing;

  return (
    <div className="p-4 pb-safe-bottom">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <button
          onClick={() => navigate('/settings')}
          className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"
        >
          <svg className="w-5 h-5 text-neutral-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex-1">
          <h1 className="text-lg font-semibold text-neutral-text">{t('settings.syncTitle')}</h1>
        </div>
        {/* Network status dot */}
        <div className="flex items-center gap-1.5">
          <span
            className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${isOnline ? 'bg-success' : 'bg-danger'}`}
          />
          <span className="text-xs text-neutral-muted">
            {isOnline ? t('settings.online') : t('settings.offline')}
          </span>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-3 gap-3 mb-4">
        <StatCard
          label={t('settings.pendingItems')}
          value={pendingCount}
          accent={pendingCount > 0 ? 'text-warning' : 'text-neutral-text'}
        />
        <StatCard
          label={t('settings.failedItems')}
          value={failedCount}
          accent={failedCount > 0 ? 'text-danger' : 'text-neutral-text'}
        />
        <StatCard
          label={t('settings.lastSync')}
          value={lastSyncAt ? formatDateTime(lastSyncAt).split(' ')[1] || '—' : '—'}
        />
      </div>

      {/* Last sync full timestamp */}
      <div className="card p-4 mb-4">
        <p className="text-xs text-neutral-muted">{t('settings.lastSync')}</p>
        <p className="text-sm text-neutral-text font-medium mt-1">{lastSyncLabel}</p>
      </div>

      {/* Sync controls */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={triggerSync}
          disabled={!canSync}
          className="btn-primary flex-1 text-sm disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isSyncing ? (
            <>
              <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              {t('settings.syncing')}
            </>
          ) : (
            t('settings.syncNow')
          )}
        </button>

        {failedCount > 0 && (
          <button
            onClick={retryFailed}
            className="btn-outline text-sm px-3 text-danger border-danger"
          >
            {t('settings.retryFailed')}
          </button>
        )}
      </div>

      {!canSync && !isSyncing && (
        <p className="text-xs text-neutral-muted text-center mb-4">
          {!isOnline
            ? t('settings.offline')
            : !apiConfigured
            ? t('settings.supabaseNotConfigured', 'Sync not configured — contact support')
            : ''}
        </p>
      )}

      {/* Sync History */}
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm font-medium text-neutral-text">{t('settings.syncHistory')}</p>
        {syncLogs.some((l) => l.status === 'completed' || l.status === 'partial') && (
          <button
            onClick={clearSynced}
            className="text-xs text-neutral-muted hover:text-neutral-text"
          >
            {t('settings.clearSynced')}
          </button>
        )}
      </div>

      {isLoadingLogs ? (
        <div className="card p-4 text-center text-sm text-neutral-muted">
          {t('common.loading')}
        </div>
      ) : syncLogs.length === 0 ? (
        <div className="card p-4 text-center text-sm text-neutral-muted">
          {t('settings.noSyncHistory')}
        </div>
      ) : (
        <div className="space-y-2">
          {syncLogs.map((log) => (
            <div key={log.id} className="card p-3">
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs text-neutral-muted">
                  {log.started_at ? formatDateTime(log.started_at) : '—'}
                </p>
                <StatusBadge status={log.status} />
              </div>
              <div className="flex gap-4 text-xs text-neutral-text">
                <span>
                  <span className="text-neutral-muted">{t('settings.recordsPushed')}: </span>
                  {log.records_pushed || 0}
                </span>
                <span>
                  <span className="text-neutral-muted">{t('settings.recordsFailed')}: </span>
                  <span className={log.records_failed > 0 ? 'text-danger' : ''}>
                    {log.records_failed || 0}
                  </span>
                </span>
              </div>
              {log.error_details && (
                <p className="text-xs text-danger mt-1 truncate">{log.error_details}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
