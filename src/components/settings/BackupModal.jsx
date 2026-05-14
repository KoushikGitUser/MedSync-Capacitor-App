import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { settingsService } from '@/services/settings.service';
import useToast from '@/hooks/useToast';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import { formatDateTime } from '@/utils/date';

/**
 * Full-screen modal for backup export and restore from file.
 */
export default function BackupModal({ onClose }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const fileInputRef = useRef(null);

  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [backupHistory, setBackupHistory] = useState([]);
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [pendingRestoreContent, setPendingRestoreContent] = useState(null);

  useEffect(() => {
    loadHistory();
  }, []);

  async function loadHistory() {
    const history = await settingsService.getBackupHistory();
    setBackupHistory(history);
  }

  async function handleCreateBackup() {
    setIsExporting(true);
    try {
      const result = await settingsService.createBackup();
      showToast({
        message: t('settings.backupSuccess', { filename: result.filename }),
        type: 'success',
      });
      loadHistory();
    } catch {
      showToast({ message: t('toast.saveFailed'), type: 'error' });
    } finally {
      setIsExporting(false);
    }
  }

  function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setPendingRestoreContent(ev.target.result);
      setShowRestoreConfirm(true);
    };
    reader.onerror = () => {
      showToast({ message: t('settings.invalidBackup'), type: 'error' });
    };
    reader.readAsText(file);
    // Reset input so the same file can be selected again
    e.target.value = '';
  }

  async function handleConfirmRestore() {
    setShowRestoreConfirm(false);
    if (!pendingRestoreContent) return;
    setIsRestoring(true);
    try {
      const result = await settingsService.restoreFromBackup(pendingRestoreContent);
      showToast({
        message: t('settings.restoreSuccess', { count: result.recordsCount }),
        type: 'success',
      });
      setTimeout(() => window.location.reload(), 1500);
    } catch {
      showToast({ message: t('settings.invalidBackup'), type: 'error' });
    } finally {
      setIsRestoring(false);
      setPendingRestoreContent(null);
    }
  }

  function formatSize(bytes) {
    return (bytes / 1024).toFixed(1);
  }

  return (
    <>
      <div className="fixed inset-0 z-[200] bg-white flex flex-col">
        {/* Header */}
        <div className="flex items-center gap-3 p-4 border-b border-neutral-border flex-shrink-0">
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-neutral-100 transition-colors"
          >
            <svg className="w-5 h-5 text-neutral-text" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h2 className="text-base font-semibold text-neutral-text">{t('settings.backupTitle')}</h2>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Actions */}
          <div className="grid grid-cols-2 gap-3">
            {/* Create Backup */}
            <button
              onClick={handleCreateBackup}
              disabled={isExporting}
              className="card p-4 flex flex-col items-center gap-2 text-center active:scale-[0.97] transition-transform disabled:opacity-50"
            >
              <span className="text-2xl">📥</span>
              <span className="text-sm font-medium text-neutral-text">
                {isExporting ? t('common.loading') : t('settings.createBackup')}
              </span>
            </button>

            {/* Restore */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isRestoring}
              className="card p-4 flex flex-col items-center gap-2 text-center active:scale-[0.97] transition-transform disabled:opacity-50"
            >
              <span className="text-2xl">📤</span>
              <span className="text-sm font-medium text-neutral-text">
                {isRestoring ? t('common.loading') : t('settings.restoreBackup')}
              </span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleFileSelect}
          />

          {/* Backup History */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-muted mb-2">
              {t('settings.backupHistory')}
            </p>
            {backupHistory.length === 0 ? (
              <div className="card p-6 text-center">
                <p className="text-sm text-neutral-muted">{t('settings.noBackups')}</p>
              </div>
            ) : (
              <div className="space-y-2">
                {backupHistory.map((entry) => (
                  <div key={entry.id} className="card p-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-neutral-text truncate max-w-[200px]">
                        {entry.file_path}
                      </p>
                      <p className="text-xs text-neutral-muted">
                        {formatDateTime(entry.created_at)} ·{' '}
                        {t('settings.backupRecords', { count: entry.records_count })} ·{' '}
                        {t('settings.backupSize', { size: formatSize(entry.file_size_bytes) })}
                      </p>
                    </div>
                    <span className="text-xs text-success font-medium flex-shrink-0">✓</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showRestoreConfirm}
        title={t('settings.restoreConfirm')}
        message={t('settings.restoreConfirmMsg')}
        confirmLabel={t('settings.restoreBackup')}
        cancelLabel={t('common.cancel')}
        onConfirm={handleConfirmRestore}
        onCancel={() => {
          setShowRestoreConfirm(false);
          setPendingRestoreContent(null);
        }}
        variant="danger"
      />
    </>
  );
}
