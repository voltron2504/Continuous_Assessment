import React, { useState, useEffect, useRef } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

// OfflineBanner listens for:
// 1. Browser-level offline (navigator.onLine goes false)
// 2. Network instability: slow round-trip time detected via a periodic HEAD request
//    to Firebase REST endpoint (or a well-known reliable URL if that fails)

const CONNECTIVITY_CHECK_URL = 'https://www.gstatic.com/generate_204';
const SLOW_THRESHOLD_MS = 3000; // > 3 s round-trip = "slow network"
const PING_INTERVAL_MS = 15000; // check every 15 s

type NetworkStatus = 'online' | 'offline' | 'slow';

export default function OfflineBanner() {
  const isOnline = useOnlineStatus();
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus>('online');
  const [dismissed, setDismissed] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  // Periodic slow-network ping (only when browser reports online)
  useEffect(() => {
    const ping = async () => {
      if (!navigator.onLine) return;
      const start = Date.now();
      try {
        await fetch(CONNECTIVITY_CHECK_URL, { method: 'HEAD', cache: 'no-store' });
        const elapsed = Date.now() - start;
        setNetworkStatus(elapsed > SLOW_THRESHOLD_MS ? 'slow' : 'online');
      } catch {
        // fetch failed even though browser says online → likely severe instability
        setNetworkStatus('slow');
      }
    };

    intervalRef.current = setInterval(ping, PING_INTERVAL_MS);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const isVisible = (networkStatus !== 'online' || !isOnline) && !dismissed;
  if (!isVisible) return null;

  const isOffline = networkStatus === 'offline' || !isOnline;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`fixed top-0 left-0 right-0 z-[9999] flex items-center justify-between gap-3 px-4 py-2.5 text-sm font-semibold shadow-lg transition-all ${
        isOffline
          ? 'bg-rose-600 text-white'
          : 'bg-amber-500 text-slate-900'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="material-symbols-outlined text-base flex-shrink-0">
          {isOffline ? 'wifi_off' : 'signal_wifi_bad'}
        </span>
        <span className="truncate">
          {isOffline
            ? 'You are offline — changes may not be saved until you reconnect.'
            : 'Slow or unstable network detected — saves may take longer than usual.'}
        </span>
      </div>

      <button
        onClick={() => setDismissed(true)}
        aria-label="Dismiss network warning"
        className="flex-shrink-0 rounded-lg p-1 hover:bg-black/10 transition-colors"
      >
        <span className="material-symbols-outlined text-base">close</span>
      </button>
    </div>
  );
}
