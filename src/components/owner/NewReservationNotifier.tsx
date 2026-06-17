import { useEffect, useRef, useState } from 'react';
import { Bell, X, Calendar, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { attachReliability } from '@/lib/realtimeReliability';

type Notice = {
  id: string;
  customer_name: string;
  party_size: number;
  scheduled_at: string;
  created_at: string;
};

interface Props {
  restaurantId: string | undefined;
  viewHref?: string;
}

// Module-level dedupe so multiple mounts (Dashboard + Orders + Reservations) don't
// each show the same card. Keyed by restaurantId → Set of reservation ids already shown.
const SHOWN_BY_RESTAURANT: Map<string, Set<string>> = new Map();
const getShownSet = (rid: string): Set<string> => {
  let s = SHOWN_BY_RESTAURANT.get(rid);
  if (!s) { s = new Set(); SHOWN_BY_RESTAURANT.set(rid, s); }
  return s;
};

/**
 * Visual top-right notification card for new reservations.
 * Mount on Dashboard, Orders, and Reservations pages — owner sees the card no matter
 * which page is open. Voice/toast/query-invalidation are handled globally by
 * <GlobalAlerts /> in OwnerLayout, so this component only adds the visual card.
 */
export const NewReservationNotifier = ({ restaurantId, viewHref = '/owner/reservations' }: Props) => {
  const { t, i18n } = useTranslation();
  const [notices, setNotices] = useState<Notice[]>([]);
  const seen = useRef<Set<string>>(new Set());
  const initialized = useRef(false);
  const pending = useRef<Notice[]>([]);

  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const shownGlobal = getShownSet(restaurantId);

    const push = (r: Notice) => {
      if (!initialized.current) { pending.current.push(r); return; }
      if (seen.current.has(r.id)) return;
      seen.current.add(r.id);
      // Cross-mount dedupe: if another mount already showed this id, skip
      if (shownGlobal.has(r.id)) return;
      shownGlobal.add(r.id);
      setNotices((prev) => {
        if (prev.some((n) => n.id === r.id)) return prev;
        return [r, ...prev].slice(0, 4);
      });
      window.setTimeout(() => {
        setNotices((prev) => prev.filter((n) => n.id !== r.id));
      }, 15000);
    };

    const subscribe = () => {
      if (cancelled) return;
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      const next = supabase
        .channel(`reservations-notifier-${restaurantId}-${Date.now()}-${Math.random().toString(36).slice(2)}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'reservations', filter: `restaurant_id=eq.${restaurantId}` },
          (payload) => push(payload.new as Notice),
        );
      const prev = channel;
      channel = next;
      if (prev) { try { supabase.removeChannel(prev); } catch { /* ignore */ } }
      next.subscribe((status) => {
        if (next !== channel) return;
        if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && !cancelled) {
          retryTimer = setTimeout(() => { if (next === channel && !cancelled) subscribe(); }, 3000);
        }
      });
    };

    const catchUp = async () => {
      try {
        const { data } = await supabase
          .from('reservations')
          .select('id, customer_name, party_size, scheduled_at, created_at')
          .eq('restaurant_id', restaurantId)
          .gte('created_at', new Date(Date.now() - 60 * 60 * 1000).toISOString())
          .order('created_at', { ascending: false })
          .limit(20);
        data?.forEach((r: any) => push(r));
      } catch { /* ignore */ }
    };

    subscribe();

    // Preload existing IDs AFTER subscribing so events during preload are buffered
    (async () => {
      try {
        const { data } = await supabase
          .from('reservations')
          .select('id')
          .eq('restaurant_id', restaurantId);
        if (cancelled) return;
        data?.forEach((r: { id: string }) => { seen.current.add(r.id); shownGlobal.add(r.id); });
      } catch { /* ignore */ }
      initialized.current = true;
      const buf = pending.current; pending.current = [];
      buf.forEach((r) => push(r));
    })();

    const detach = attachReliability(
      () => { if ((channel as any)?.state !== 'joined') subscribe(); },
      () => catchUp(),
    );

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (channel) { try { supabase.removeChannel(channel); } catch { /* ignore */ } }
      detach();
    };
  }, [restaurantId]);

  const dismiss = (id: string) => setNotices((prev) => prev.filter((n) => n.id !== id));

  if (notices.length === 0) return null;

  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-GB';

  return (
    <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 w-[min(360px,calc(100vw-2rem))] pointer-events-none">
      {notices.map((n) => (
        <div
          key={n.id}
          className="pointer-events-auto rounded-2xl border-2 border-primary/40 bg-card shadow-2xl p-3 flex items-start gap-3 animate-in slide-in-from-right-4 fade-in"
          role="alert"
        >
          <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 animate-pulse">
            <Calendar className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5 text-primary" />
              <p className="text-[11px] font-extrabold uppercase tracking-wide text-primary">
                {t('ownerReservations.newReservationTitle', 'নতুন বুকিং!')}
              </p>
            </div>
            <p className="font-bold text-sm leading-tight mt-0.5 truncate">
              {n.customer_name}
              <span className="text-muted-foreground font-normal"> · <Users className="w-3 h-3 inline -mt-0.5" /> {n.party_size}</span>
            </p>
            <p className="text-xs text-muted-foreground tabular-nums mt-0.5">
              {new Date(n.scheduled_at).toLocaleString(locale)}
            </p>
            <Link
              to={viewHref}
              onClick={() => dismiss(n.id)}
              className="inline-block mt-2 text-[11px] font-bold text-primary underline underline-offset-2"
            >
              {t('ownerComp.viewOrder', 'View')} →
            </Link>
          </div>
          <button
            onClick={() => dismiss(n.id)}
            className="text-muted-foreground hover:text-foreground shrink-0 p-1 -m-1"
            aria-label={t('ownerComp.dismiss')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
