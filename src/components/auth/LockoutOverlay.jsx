import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

export default function LockoutOverlay({ until, onExpired }) {
  const { t } = useTranslation();
  const [remaining, setRemaining] = useState('');

  useEffect(() => {
    function updateTimer() {
      const diff = new Date(until).getTime() - Date.now();
      if (diff <= 0) {
        onExpired?.();
        return;
      }
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setRemaining(`${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`);
    }

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [until, onExpired]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-surface p-4">
      <div className="w-full max-w-sm text-center">
        {/* Lock icon */}
        <div className="mx-auto w-16 h-16 rounded-full bg-danger/10 flex items-center justify-center mb-4">
          <svg
            className="w-8 h-8 text-danger"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
        </div>

        <h2 className="text-lg font-semibold text-neutral-text mb-2">
          {t('auth.accountLocked')}
        </h2>
        <p className="text-sm text-neutral-muted mb-6">
          {t('auth.accountLockedMsg')}
        </p>

        {/* Countdown */}
        <div className="text-3xl font-mono font-bold text-danger">
          {remaining}
        </div>
      </div>
    </div>
  );
}
