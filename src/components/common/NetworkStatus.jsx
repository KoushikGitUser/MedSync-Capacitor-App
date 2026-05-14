import { useState, useEffect } from 'react';
import { Capacitor } from '@capacitor/core';

export default function NetworkStatus() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      let removeListener;
      import('@capacitor/network').then(({ Network }) => {
        Network.getStatus().then((status) => setIsOnline(status.connected));
        Network.addListener('networkStatusChange', (status) => {
          setIsOnline(status.connected);
        }).then((handle) => {
          removeListener = handle;
        });
      });
      return () => {
        if (removeListener) removeListener.remove();
      };
    } else {
      setIsOnline(navigator.onLine);
      const handleOnline = () => setIsOnline(true);
      const handleOffline = () => setIsOnline(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  return (
    <span
      className="flex items-center gap-1 flex-shrink-0"
      aria-label={isOnline ? 'Online' : 'Offline'}
    >
      <span
        className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${
          isOnline ? 'bg-green-300' : 'bg-red-300'
        }`}
      />
      <span className={`text-[11px] font-medium ${isOnline ? 'text-green-200' : 'text-red-200'}`}>
        {isOnline ? 'Online' : 'Offline'}
      </span>
    </span>
  );
}
