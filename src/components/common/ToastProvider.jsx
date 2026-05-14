import { createContext, useState, useCallback } from 'react';
import Toast from './Toast';

export const ToastContext = createContext(null);

let toastId = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback(({ message, type = 'success', duration }) => {
    const id = ++toastId;
    const defaultDuration =
      type === 'error' ? null : type === 'warning' ? 5000 : 3000;
    const finalDuration = duration !== undefined ? duration : defaultDuration;

    setToasts((prev) => [...prev, { id, message, type, duration: finalDuration }]);

    if (finalDuration) {
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, finalDuration);
    }
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearAllToasts = useCallback(() => {
    setToasts([]);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, clearAllToasts }}>
      {children}
      <div className="fixed top-14 left-0 right-0 z-[100] flex flex-col items-center gap-2 px-4 pointer-events-none">
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            message={toast.message}
            type={toast.type}
            onDismiss={() => dismissToast(toast.id)}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
