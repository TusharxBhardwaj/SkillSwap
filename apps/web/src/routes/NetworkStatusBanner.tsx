import * as React from 'react';
import { WifiOff } from 'lucide-react';

export function NetworkStatusBanner() {
  const [online, setOnline] = React.useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  React.useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2 border-b border-warning/40 bg-accent-soft px-4 py-2 text-xs font-medium text-text"
    >
      <WifiOff className="h-4 w-4 text-warning" strokeWidth={1.5} aria-hidden="true" />
      <span>You are offline. Changes will not sync until your connection returns.</span>
    </div>
  );
}
