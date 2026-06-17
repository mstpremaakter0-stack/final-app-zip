import { useOwnerRiderVisibility } from '@/hooks/useOwnerRiderVisibility';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

interface Props { restaurantId?: string; entryUserId?: string }

export function RiderRequestTicker({ restaurantId, entryUserId }: Props) {
  const { data } = useOwnerRiderVisibility(restaurantId, entryUserId);
  const [, setTick] = useState(0);
  const prevStatus = useRef<Record<string, string>>({});
  const firstLoad = useRef(true);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const rows = data?.ticker || [];

  // Toast on status transitions (rejected / expired / accepted)
  useEffect(() => {
    if (!rows.length) return;
    if (firstLoad.current) {
      rows.forEach((r) => { prevStatus.current[r.id] = r.status; });
      firstLoad.current = false;
      return;
    }
    rows.forEach((r) => {
      const prev = prevStatus.current[r.id];
      if (prev && prev !== r.status) {
        if (r.status === 'rejected') {
          toast.error(`❌ ${r.rider_name} order #${r.order_code} reject করেছে — অন্য rider খোঁজা হচ্ছে`, { duration: 6000 });
        } else if (r.status === 'expired') {
          toast.warning(`⏱️ ${r.rider_name} response দেয়নি (#${r.order_code}) — next rider`, { duration: 5000 });
        } else if (r.status === 'accepted') {
          toast.success(`✅ ${r.rider_name} accept করেছে order #${r.order_code}`, { duration: 5000 });
        }
      }
      prevStatus.current[r.id] = r.status;
    });
  }, [rows]);

  if (rows.length === 0) return null;

  const now = Date.now();
  return (
    <div className="mb-3 -mx-1 px-1 overflow-x-auto">
      <div className="flex items-center gap-1.5 text-[11px] mb-1">
        <span className="font-bold text-muted-foreground">📡 Rider Requests:</span>
      </div>
      <div className="flex items-center gap-2 pb-1">
        {rows.map((r) => {
          const expMs = new Date(r.expires_at).getTime();
          const left = Math.max(0, Math.round((expMs - now) / 1000));
          const isPending = r.status === 'pending' && left > 0;
          const color =
            r.status === 'accepted' ? 'bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/40'
            : r.status === 'rejected' || r.status === 'expired' ? 'bg-destructive/15 text-destructive border-destructive/40 animate-pulse'
            : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/40';
          return (
            <div key={r.id} className={`shrink-0 px-2 py-1 rounded-md border text-[10px] font-mono ${color}`}>
              <span className="font-bold">#{r.order_code}</span>
              <span className="opacity-70"> → </span>
              <span>{r.rider_name}</span>
              <span className="opacity-60"> · {r.status}</span>
              {isPending && <span className="ml-1 font-bold">{left}s</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
