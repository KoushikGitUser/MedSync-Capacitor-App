import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { generateUUID } from '@/utils/uuid';

/**
 * Step 2 of onboarding — Device setup.
 * Detects platform and generates a device UUID.
 *
 * @param {{ data: object, onChange: (field: string, value: string) => void, onNext: () => void, onBack: () => void }} props
 */
export default function Step2DeviceSetup({ data, onChange, onNext, onBack }) {
  const { t } = useTranslation();
  const [platform, setPlatform] = useState('web');

  useEffect(() => {
    // Detect platform
    try {
      const detected = Capacitor.getPlatform();
      setPlatform(detected);
    } catch {
      setPlatform('web');
    }

    // Generate device UUID if not already set
    if (!data.deviceId) {
      const uuid = generateUUID();
      onChange('deviceId', uuid);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const platformLabel =
    platform === 'android' ? 'Android' : platform === 'ios' ? 'iOS' : 'Web';

  const isWeb = platform === 'web';

  const truncatedId = data.deviceId
    ? `${data.deviceId.slice(0, 8)}...${data.deviceId.slice(-4)}`
    : '...';

  return (
    <div className="flex flex-col gap-6">
      <div className="card flex flex-col items-center py-8 px-6">
        {/* Platform icon */}
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
          {isWeb ? (
            /* Monitor icon */
            <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25A2.25 2.25 0 015.25 3h13.5A2.25 2.25 0 0121 5.25z" />
            </svg>
          ) : (
            /* Phone icon */
            <svg className="w-8 h-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" />
            </svg>
          )}
        </div>

        {/* Platform info */}
        <div className="text-center space-y-2 w-full">
          <div className="flex justify-between items-center px-4 py-2 bg-neutral-surface rounded-lg">
            <span className="text-sm text-neutral-muted">{t('onboarding.platform')}</span>
            <span className="text-sm font-medium text-neutral-text">{platformLabel}</span>
          </div>
          <div className="flex justify-between items-center px-4 py-2 bg-neutral-surface rounded-lg">
            <span className="text-sm text-neutral-muted">{t('onboarding.deviceId')}</span>
            <span className="text-sm font-mono font-medium text-neutral-text">{truncatedId}</span>
          </div>
        </div>

        {/* Browser mode info */}
        {isWeb && (
          <div className="mt-4 w-full p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm text-blue-700 font-medium">{t('onboarding.browserMode')}</p>
            <p className="text-xs text-blue-600 mt-1">{t('onboarding.browserModeDesc')}</p>
          </div>
        )}
      </div>

      {/* Navigation buttons */}
      <div className="flex gap-3">
        <button onClick={onBack} className="btn-outline flex-1">
          {t('onboarding.previous')}
        </button>
        <button onClick={onNext} className="btn-primary flex-1">
          {t('onboarding.next')}
        </button>
      </div>
    </div>
  );
}
