import { Capacitor } from '@capacitor/core';
import { useTranslation } from 'react-i18next';

/**
 * Placeholder card for Bluetooth printer configuration.
 * Shows a "mobile only" message in browser mode.
 */
export default function PrinterCard() {
  const { t } = useTranslation();
  const isNative = Capacitor.isNativePlatform();

  return (
    <div className="card p-4 flex items-start gap-3">
      <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 text-lg">
        🖨️
      </div>
      <div className="flex-1">
        <p className="text-sm font-medium text-neutral-text">{t('settings.printerTitle')}</p>
        <p className="text-xs text-neutral-muted mt-1">
          {isNative ? t('settings.printerDesc') : t('settings.printerBrowserMsg')}
        </p>
        {isNative && (
          <button className="btn-secondary text-xs mt-3" disabled>
            {t('settings.syncNow')}
          </button>
        )}
      </div>
    </div>
  );
}
