import { create } from 'zustand';

const useAuthStore = create((set) => ({
  // Core auth state
  user: null,
  isAuthenticated: false,
  isInitialized: false,

  // Onboarding
  isOnboarded: false,

  // PIN state
  isPinSet: false,
  isPinExpired: false,
  showPinSetup: false,
  loginMode: 'password', // 'password' | 'pin'

  // Lockout state
  isLockedOut: false,
  lockoutUntil: null,
  passwordAttemptsRemaining: 5,
  pinAttemptsRemaining: 3,

  // Remembered user (for PIN login)
  rememberedUserId: null,
  rememberedUserName: null,

  // Actions
  login: (user) => set({ user, isAuthenticated: true }),

  logout: () =>
    set({
      user: null,
      isAuthenticated: false,
      isPinSet: false,
      isPinExpired: false,
      showPinSetup: false,
      loginMode: 'password',
      isLockedOut: false,
      lockoutUntil: null,
      passwordAttemptsRemaining: 5,
      pinAttemptsRemaining: 3,
      rememberedUserId: null,
      rememberedUserName: null,
    }),

  setUser: (user) => set({ user }),
  setInitialized: (value) => set({ isInitialized: value }),
  setOnboarded: (value) => set({ isOnboarded: value }),

  setPinState: ({ isPinSet, isPinExpired }) => set({ isPinSet, isPinExpired }),
  setShowPinSetup: (value) => set({ showPinSetup: value }),
  setLoginMode: (mode) => set({ loginMode: mode }),

  setLockout: (until) =>
    set({
      isLockedOut: !!until,
      lockoutUntil: until,
    }),

  setAttemptsRemaining: (type, count) =>
    set(
      type === 'password'
        ? { passwordAttemptsRemaining: count }
        : { pinAttemptsRemaining: count }
    ),

  setRememberedUser: (id, name) =>
    set({ rememberedUserId: id, rememberedUserName: name }),
}));

export default useAuthStore;
