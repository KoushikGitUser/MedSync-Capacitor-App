import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuthStore from '@/stores/authStore';
import usePharmacyStore from '@/stores/pharmacyStore';
import useToast from '@/hooks/useToast';
import authService from '@/services/auth.service';
import { validatePhone, validatePassword } from '@/utils/validators';
import PinInput from '@/components/auth/PinInput';
import LockoutOverlay from '@/components/auth/LockoutOverlay';

export default function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const loginMode = useAuthStore((s) => s.loginMode);
  const rememberedUserId = useAuthStore((s) => s.rememberedUserId);
  const rememberedUserName = useAuthStore((s) => s.rememberedUserName);
  const isLockedOut = useAuthStore((s) => s.isLockedOut);
  const lockoutUntil = useAuthStore((s) => s.lockoutUntil);
  const login = useAuthStore((s) => s.login);
  const setLoginMode = useAuthStore((s) => s.setLoginMode);
  const setLockout = useAuthStore((s) => s.setLockout);
  const setShowPinSetup = useAuthStore((s) => s.setShowPinSetup);
  const setPinState = useAuthStore((s) => s.setPinState);
  const setRememberedUser = useAuthStore((s) => s.setRememberedUser);
  const loadPharmacy = usePharmacyStore((s) => s.loadPharmacy);

  // Password mode state
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // PIN mode state
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');

  const handlePasswordLogin = async (e) => {
    e.preventDefault();

    // Validate
    const phoneResult = validatePhone(phone);
    const passwordResult = validatePassword(password);
    const newErrors = {};
    if (!phoneResult.valid) newErrors.phone = phoneResult.error;
    if (!passwordResult.valid) newErrors.password = passwordResult.error;

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      const result = await authService.loginWithPhone(phone, password);

      if (!result.success) {
        // Check if locked out
        const lockout = authService.checkLockout();
        if (lockout.locked) {
          setLockout(lockout.until);
        }
        showToast({ message: result.error, type: 'error' });
        setIsSubmitting(false);
        return;
      }

      // Success
      login(result.user);
      if (result.pharmacy) {
        loadPharmacy(result.pharmacy);
      }

      if (rememberMe) {
        await authService.rememberSession(result.user.id);
        setRememberedUser(result.user.id, result.user.name);
      }

      // Check if user has PIN set
      const hasPIN = await authService.hasPIN(result.user.id);
      if (!hasPIN) {
        setShowPinSetup(true);
      } else {
        setPinState({ isPinSet: true, isPinExpired: false });
      }

      navigate('/dashboard', { replace: true });
    } catch (err) {
      console.error('[LoginPage] Login error:', err);
      showToast({ message: t('auth.loginFailed'), type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePinComplete = async (pinValue) => {
    setPinError('');

    try {
      const result = await authService.loginWithPIN(rememberedUserId, pinValue);

      if (!result.success) {
        setPin('');
        if (result.forcePassword) {
          setLoginMode('password');
          showToast({ message: result.error, type: 'warning' });
          return;
        }
        setPinError(result.error);
        return;
      }

      // Success
      login(result.user);
      if (result.pharmacy) {
        loadPharmacy(result.pharmacy);
      }

      navigate('/dashboard', { replace: true });
    } catch (err) {
      console.error('[LoginPage] PIN login error:', err);
      setPin('');
      setPinError(t('auth.loginFailed'));
    }
  };

  const handleLockoutExpired = () => {
    setLockout(null);
    authService.resetAttempts('password');
  };

  const switchToPasswordMode = () => {
    setLoginMode('password');
    setPin('');
    setPinError('');
  };

  // Show lockout overlay
  if (isLockedOut && lockoutUntil) {
    return <LockoutOverlay until={lockoutUntil} onExpired={handleLockoutExpired} />;
  }

  // PIN login mode
  if (loginMode === 'pin' && rememberedUserId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-surface p-4">
        <div className="w-full max-w-sm text-center">
          <h1 className="text-xl font-semibold text-neutral-text mb-2">
            {t('auth.welcomeBack', { name: rememberedUserName || '' })}
          </h1>
          <p className="text-sm text-neutral-muted mb-8">
            {t('auth.enterPin')}
          </p>

          <PinInput
            value={pin}
            onChange={setPin}
            onComplete={handlePinComplete}
            error={pinError}
          />

          <button
            onClick={switchToPasswordMode}
            className="mt-6 text-sm text-primary font-medium"
          >
            {t('auth.signInWithPassword')}
          </button>
        </div>
      </div>
    );
  }

  // Password login mode
  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-surface p-4">
      <div className="w-full max-w-sm">
        <h1 className="text-xl font-semibold text-neutral-text mb-6 text-center">
          {t('auth.login')}
        </h1>

        <form onSubmit={handlePasswordLogin} className="card flex flex-col gap-3 p-5">
          {/* Phone */}
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('auth.phone')}
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-muted text-xs">
                +91
              </span>
              <input
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                  setErrors((prev) => ({ ...prev, phone: null }));
                }}
                placeholder="9876543210"
                maxLength={10}
                className={`input-field text-sm pl-10 ${errors.phone ? 'border-danger' : ''}`}
              />
            </div>
            {errors.phone && (
              <p className="text-danger text-xs mt-0.5">{errors.phone}</p>
            )}
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-medium text-neutral-text mb-1">
              {t('auth.password')}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrors((prev) => ({ ...prev, password: null }));
                }}
                placeholder="Enter password"
                className={`input-field text-sm pr-10 ${errors.password ? 'border-danger' : ''}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-muted"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  {showPassword ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L3 3m6.878 6.879L21 21" />
                  ) : (
                    <>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </>
                  )}
                </svg>
              </button>
            </div>
            {errors.password && (
              <p className="text-danger text-xs mt-0.5">{errors.password}</p>
            )}
          </div>

          {/* Remember me */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded border-neutral-border text-primary focus:ring-primary"
            />
            <span className="text-xs text-neutral-muted">{t('auth.rememberMe')}</span>
          </label>

          {/* Submit */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary w-full text-sm"
          >
            {isSubmitting ? t('common.loading') : t('auth.loginButton')}
          </button>

          {/* Link to onboarding */}
          <Link
            to="/onboarding"
            className="text-sm text-primary text-center font-medium"
          >
            {t('auth.newPharmacy')}
          </Link>
        </form>
      </div>
    </div>
  );
}
