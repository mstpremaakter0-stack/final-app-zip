import { Link } from 'react-router-dom';
import { WifiOff, RefreshCw, AlertCircle } from 'lucide-react';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { cn } from '@/lib/utils';

/**
 * Slim global status bar fixed to the bottom of the screen.
 * - Offline: red bar with pending count
 * - Syncing: amber bar with spinner
 * - Failed: orange bar linking to /sync-errors
 * - All synced: hidden
 */
export const OfflineStatusBar = () => {
  const { online, pending, failed, syncing } = useOfflineSync();

  const show = !online || syncing || failed > 0 || pending > 0;
  if (!show) return null;

  let tone: 'red' | 'amber' | 'orange' = 'amber';
  let icon = <RefreshCw className="h-3.5 w-3.5 animate-spin" />;
  let label: React.ReactNode = 'Syncing…';

  if (!online) {
    tone = 'red';
    icon = <WifiOff className="h-3.5 w-3.5" />;
    label = pending > 0
      ? `অফলাইন · ${pending} টি অপেক্ষমাণ`
      : 'অফলাইন · ক্যাশ থেকে দেখানো হচ্ছে';
  } else if (syncing) {
    tone = 'amber';
    icon = <RefreshCw className="h-3.5 w-3.5 animate-spin" />;
    label = `Syncing ${pending > 0 ? `(${pending})` : ''}…`;
  } else if (failed > 0) {
    tone = 'orange';
    icon = <AlertCircle className="h-3.5 w-3.5" />;
    label = (
      <Link to="/sync-errors" className="underline underline-offset-2">
        {failed} টি sync ব্যর্থ · দেখুন
      </Link>
    );
  } else if (pending > 0) {
    tone = 'amber';
    label = `${pending} টি অপেক্ষমাণ`;
  }

  return (
    <div
      role="status"
      className={cn(
        'fixed inset-x-0 bottom-0 z-[60] px-3 py-1.5 text-xs font-medium text-white',
        'flex items-center justify-center gap-2 shadow-md',
        tone === 'red' && 'bg-destructive',
        tone === 'amber' && 'bg-amber-600',
        tone === 'orange' && 'bg-orange-600',
      )}
    >
      {icon}
      <span>{label}</span>
    </div>
  );
};

export default OfflineStatusBar;
