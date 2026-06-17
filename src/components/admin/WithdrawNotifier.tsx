import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useIsSuperAdmin } from '@/hooks/useIsSuperAdmin';

/** Plays a short repeating beep to alert the admin to a new withdraw request. */
function playBeep() {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    [0, 0.35, 0.7].forEach((offset) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(880, now + offset);
      o.frequency.setValueAtTime(660, now + offset + 0.12);
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.exponentialRampToValueAtTime(0.35, now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(now + offset);
      o.stop(now + offset + 0.28);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1500);
  } catch {}
}

/**
 * Super-admin global listener: fires on new rider withdrawal requests.
 * Plays a beep + shows a persistent toast with a link to the Settlements tab.
 */
export default function WithdrawNotifier() {
  const { data: isSuper } = useIsSuperAdmin();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const startedAt = useRef<string>(new Date().toISOString());

  useEffect(() => {
    if (!isSuper) return;

    const ch = supabase
      .channel('admin-withdraw-requests')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'rider_settlement_requests' },
        async (payload: any) => {
          const row = payload.new;
          if (!row) return;
          // Ignore stale rows that might arrive on reconnect
          if (row.requested_at && row.requested_at < startedAt.current) return;

          let riderName = 'একজন রাইডার';
          try {
            const { data: r } = await (supabase as any)
              .from('riders').select('name, phone').eq('id', row.rider_id).maybeSingle();
            if (r?.name) riderName = r.name;
          } catch {}

          playBeep();
          toast.success(
            `💸 নতুন Withdraw Request · ${riderName} · ৳${Number(row.amount).toFixed(0)}`,
            {
              duration: 20000,
              action: {
                label: 'দেখুন',
                onClick: () => navigate('/admin-portal-x7k9/rider-management'),
              },
            },
          );
          qc.invalidateQueries({ queryKey: ['admin-settlements'] });
        },
      )
      .subscribe();

    return () => { supabase.removeChannel(ch); };
  }, [isSuper, navigate, qc]);

  return null;
}
