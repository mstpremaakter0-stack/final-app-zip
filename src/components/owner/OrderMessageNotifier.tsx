import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface Props {
  restaurantId: string;
  /** Where to send the owner when they tap the toast. */
  viewHref?: string;
}

/**
 * Listens for new customer/rider messages on any online order belonging to this
 * restaurant and plays a chime + toast on the owner dashboard.
 */
export default function OrderMessageNotifier({ restaurantId, viewHref = '/owner/online' }: Props) {
  const nav = useNavigate();
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mountedAtRef = useRef<number>(Date.now());

  const playChime = () => {
    try {
      if (!audioCtxRef.current) {
        const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!Ctx) return;
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current!;
      const now = ctx.currentTime;
      [880, 1180].forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = freq;
        g.gain.setValueAtTime(0, now + i * 0.18);
        g.gain.linearRampToValueAtTime(0.22, now + i * 0.18 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 0.22);
        o.connect(g).connect(ctx.destination);
        o.start(now + i * 0.18);
        o.stop(now + i * 0.18 + 0.25);
      });
    } catch { /* noop */ }
  };

  useEffect(() => {
    if (!restaurantId) return;
    const ch = supabase
      .channel(`owner_msgs_${restaurantId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_messages', filter: `restaurant_id=eq.${restaurantId}` },
        (payload) => {
          const m = payload.new as any;
          if (!m || m.sender_role === 'owner') return;
          // Ignore historical replays older than mount
          if (new Date(m.created_at).getTime() < mountedAtRef.current - 5000) return;
          playChime();
          toast.message(
            m.sender_role === 'rider' ? '🛵 রাইডার মেসেজ' : '💬 কাস্টমার মেসেজ',
            {
              description: m.message?.slice(0, 120),
              action: { label: 'দেখুন', onClick: () => nav(viewHref) },
              duration: 8000,
            }
          );
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [restaurantId, viewHref, nav]);

  return null;
}
