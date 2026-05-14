import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import useAuthStore from '@/stores/authStore';
import useToast from '@/hooks/useToast';
import authService from '@/services/auth.service';
import PinInput from './PinInput';

export default function PinSetupModal() {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const user = useAuthStore((s) => s.user);
  const setShowPinSetup = useAuthStore((s) => s.setShowPinSetup);
  const setPinState = useAuthStore((s) => s.setPinState);

  const [step, setStep] = useState('enter'); // 'enter' | 'confirm'
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handlePinEntered = (value) => {
    setPin(value);
    setError('');
    setStep('confirm');
    setConfirmPin('');
  };

  const handleConfirmComplete = async (value) => {
    if (value !== pin) {
      setError(t('auth.pinMismatch'));
      setConfirmPin('');
      return;
    }

    setIsSubmitting(true);
    try {
      await authService.setupPIN(user.id, pin);
      setPinState({ isPinSet: true, isPinExpired: false });
      setShowPinSetup(false);
      showToast({ message: t('auth.pinSetSuccess'), type: 'success' });
    } catch (err) {
      console.error('[PinSetupModal] Failed to set PIN:', err);
      setError('Failed to set PIN. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = () => {
    setShowPinSetup(false);
  };

  const handleBack = () => {
    setStep('enter');
    setPin('');
    setConfirmPin('');
    setError('');
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" />

      {/* Modal */}
      <div className="relative bg-white rounded-xl shadow-xl w-full max-w-sm p-6 text-center">
        {/* Lock icon */}
        <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
          <svg
            className="w-6 h-6 text-primary"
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

        <h2 className="text-lg font-semibold text-neutral-text mb-1">
          {t('auth.setPin')}
        </h2>
        <p className="text-sm text-neutral-muted mb-6">
          {step === 'enter' ? t('auth.setPinDesc') : t('auth.confirmPin')}
        </p>

        {step === 'enter' ? (
          <PinInput
            value={pin}
            onChange={setPin}
            onComplete={handlePinEntered}
            error={error}
          />
        ) : (
          <>
            <PinInput
              value={confirmPin}
              onChange={setConfirmPin}
              onComplete={handleConfirmComplete}
              error={error}
              disabled={isSubmitting}
            />
            <button
              onClick={handleBack}
              className="mt-3 text-sm text-primary font-medium"
            >
              {t('common.back')}
            </button>
          </>
        )}

        <button
          onClick={handleSkip}
          className="mt-6 block w-full text-sm text-neutral-muted font-medium"
        >
          {t('auth.skipPinSetup')}
        </button>
      </div>
    </div>
  );
}
