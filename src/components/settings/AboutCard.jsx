import { Capacitor } from '@capacitor/core';
import { useTranslation } from 'react-i18next';

const APP_VERSION = '1.0.0';

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-neutral-border last:border-0">
      <span className="text-xs text-neutral-muted">{label}</span>
      <span className="text-sm text-neutral-text font-medium">{value}</span>
    </div>
  );
}

/**
 * Read-only card showing app version, platform, and support info.
 */
export default function AboutCard() {
  const { t } = useTranslation();
  const platform = Capacitor.getPlatform();

  return (
    <div className="card p-4">
      <p className="text-sm font-semibold text-neutral-text mb-3">{t('settings.aboutTitle')}</p>
      <Row label={t('settings.appName')} value="MedSync Pro" />
      <Row label={t('settings.versionLabel')} value={APP_VERSION} />
      <Row label={t('settings.platformLabel')} value={platform} />
      <div className="pt-2 mt-1">
        <p className="text-xs text-neutral-muted mb-1">{t('settings.supportContact')}</p>
        <a
          href={`mailto:${t('settings.supportEmail')}`}
          className="text-sm text-primary"
        >
          {t('settings.supportEmail')}
        </a>
      </div>
    </div>
  );
}
