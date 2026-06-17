import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertTriangle, RefreshCw, Bike } from 'lucide-react';
import { useOwnerRiderVisibility, retryDispatch } from '@/hooks/useOwnerRiderVisibility';
import { useEffect, useRef, useState } from 'react';
import { announceRiderEvent, unlockVoice } from '@/lib/banglaVoice';
import { isVoiceMuted } from '@/hooks/useVoiceMute';
import { toast } from 'sonner';
import { AssignRiderDialog } from '@/components/owner/AssignRiderDialog';

interface Props { restaurantId?: string; entryUserId?: string }

export function PendingDispatchBanner({ restaurantId, entryUserId }: Props) {
  const { data } = useOwnerRiderVisibility(restaurantId, entryUserId);
  const pending = data?.pendingDispatch || [];
  const alertedRef = useRef<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [assignOrder, setAssignOrder] = useState<any | null>(null);

  useEffect(() => {
    for (const p of pending) {
      const key = `${p.id}-${p.reason}`;
      if (alertedRef.current.has(key)) continue;
      alertedRef.current.add(key);
      if (!isVoiceMuted() && p.reason === 'all_rejected') {
        unlockVoice().catch(() => {});
        announceRiderEvent('rejected_all', 'সকল রাইডার');
      }
    }
  }, [pending]);

  if (pending.length === 0) return null;

  const handleRetry = async (id: string) => {
    setBusy(id);
    try {
      await retryDispatch(id);
      toast.success('Dispatch retried');
      // Allow re-alert if it fails again
      alertedRef.current.delete(`${id}-all_rejected`);
      alertedRef.current.delete(`${id}-unassigned`);
    } catch (e: any) {
      toast.error(e?.message || 'Retry failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="p-3 mb-3 border-destructive bg-destructive/10 animate-in fade-in">
      <div className="flex items-start gap-2">
        <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="font-bold text-destructive text-sm">
            🚨 {pending.length} টি অর্ডারে rider assign হয়নি
          </p>
          <div className="space-y-1.5 mt-2">
            {pending.slice(0, 4).map((p) => (
              <div key={p.id} className="flex items-center gap-2 bg-background/60 rounded p-2 text-xs">
                <div className="flex-1 min-w-0">
                  <p className="font-mono font-bold">#{p.order_code}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {p.customer_name} · {Math.round(p.age_seconds / 60)}m old ·{' '}
                    {p.reason === 'all_rejected' ? '🔴 সব rider reject করেছে' : '⏳ এখনো assign হয়নি'}
                    {p.total_attempts > 0 && ` · ${p.total_attempts} attempt`}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => setAssignOrder(p)}
                  title="রাইডার বাছুন"
                >
                  <Bike className="w-3 h-3 mr-1" /> বাছুন
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  className="h-7 text-[11px]"
                  disabled={busy === p.id}
                  onClick={() => handleRetry(p.id)}
                >
                  <RefreshCw className={`w-3 h-3 mr-1 ${busy === p.id ? 'animate-spin' : ''}`} />
                  Retry
                </Button>
              </div>
            ))}
          </div>
        </div>
      </div>
      {assignOrder && (
        <AssignRiderDialog
          open
          onClose={() => setAssignOrder(null)}
          order={{ ...assignOrder, id: assignOrder.id, order_code: assignOrder.order_code }}
        />
      )}
    </Card>
  );
}
