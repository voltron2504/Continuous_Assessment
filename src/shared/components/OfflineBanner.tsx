import React, { useState, useEffect } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

// OfflineBanner listens for:
// 1. Browser-level offline (navigator.onLine goes false)
// 2. Network instability: slow connection detected via the Network Information API
//    (navigator.connection.effectiveType), with no external fetch to avoid CORS errors

type NetworkStatus = 'online' | 'offline' | 'slow';

export default function OfflineBanner() {
  const isOnline = useOnlineStatus();
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus>('online');
  const [dismissed, setDismissed] = useState(false);

  // Reset dismissal when network recovers from offline/slow
  useEffect(() => {
    if (networkStatus === 'online' && isOnline) {
      // Auto-hide after 3 s when back online
      const timer = setTimeout(() => setDismissed(true), 3000);
      return () => clearTimeout(timer);
    }
    // Show again whenever connection drops
    setDismissed(false);
  }, [networkStatus, isOnline]);

  // Browser-level offline detection
  useEffect(() => {
    if (!isOnline) {
      setNetworkStatus('offline');
      setDismissed(false);
    } else if (networkStatus === 'offline') {
      setNetworkStatus('online');
    }
  }, [isOnline]); // eslint-disable-line react-hooks/exhaustive-deps

  // Slow-network detection using browser-native Network Information API
  // No external fetch needed — avoids CORS errors entirely
  useEffect(() => {
    const connection =
      (navigator as any).connection ||
      (navigator as any).mozConnection ||
      (navigator as any).webkitConnection;

    const checkNetworkQuality = () => {
      if (!navigator.onLine) return; // handled by the offline effect above
      if (connection) {
        const effectiveType = connection.effectiveType as string; // 'slow-2g' | '2g' | '3g' | '4g'
        const isSlow =
          effectiveType === 'slow-2g' || effectiveType === '2g' || effectiveType === '3g';
        setNetworkStatus(isSlow ? 'slow' : 'online');
      }
    };

    if (connection) {
      connection.addEventListener('change', checkNetworkQuality);
      checkNetworkQuality(); // run once on mount
    }

    return () => {
      if (connection) connection.removeEventListener('change', checkNetworkQuality);
    };
  }, []);

  const isVisible = (networkStatus !== 'online' || !isOnline) && !dismissed;
  if (!isVisible) return null;

  const isOffline = networkStatus === 'offline' || !isOnline;

  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999]">
      <button
        onClick={() => setDismissed(true)}
        role="alert"
        aria-live="assertive"
        title={
          isOffline
            ? 'You are offline — changes may not be saved until you reconnect.'
            : 'Slow or unstable network detected — saves may take longer than usual.'
        }
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold shadow-md transition-all hover:scale-105 active:scale-95 ${
          isOffline ? 'bg-rose-600 text-white' : 'bg-rose-500 text-white'
        }`}
      >
        <span className="material-symbols-outlined text-[1rem] flex-shrink-0">
          {isOffline ? 'wifi_off' : 'signal_wifi_bad'}
        </span>
        <span>{isOffline ? 'Offline' : 'Network Issue'}</span>
      </button>
    </div>
  );
}
