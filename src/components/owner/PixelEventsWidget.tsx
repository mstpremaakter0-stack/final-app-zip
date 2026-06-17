import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Activity, RefreshCw, Lock, MessageCircle, CheckCircle2, XCircle } from 'lucide-react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { usePlatformSettings } from '@/hooks/usePlatformSettings';

type Row = { id: number; event_name: string; value_bdt: number | null; fired_at: string; status: string };

function maskId(v: string | null | undefined): string {
  if (!v) return '—';
  const s = String(v);
  if (s.length <= 6) return s.replace(/.(?=.{2})/g, '•');
  return s.slice(0, 4) + '••••' + s.slice(-3);
}

/**
 * Read-only widget — owner sees their own restaurant's masked pixel IDs,
 * today's tracked events, and a "Contact admin" CTA. They cannot edit IDs;
 * only super-admin can change them from /admin-portal-x7k9/pixel-analytics.
 */
export default function PixelEventsWidget() {
  const { data: restaurant } = useOwnerRestaurant();
  const { data: settings } = usePlatformSettings();
  const restaurantId = restaurant?.id;

  // Pixel IDs (read directly from the restaurant row; owner can SELECT their own).
  const { data: pixels } = useQuery({
    queryKey: ['owner-pixel-ids', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('restaurants')
        .select('fb_pixel_id, ga_measurement_id, gtm_container_id, tracking_active')
        .eq('id', restaurantId!)
        .maybeSingle();
      if (error) throw error;
      return data as {
        fb_pixel_id: string | null;
        ga_measurement_id: string | null;
        gtm_container_id: string | null;
        tracking_active: boolean | null;
      } | null;
    },
  });

  const { data: events = [], isFetching, refetch } = useQuery({
    queryKey: ['owner-pixel-events', restaurantId],
    enabled: !!restaurantId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_owner_pixel_events', {
        _restaurant_id: restaurantId, _limit: 100,
      });
      if (error) throw error;
      return (data || []) as Row[];
    },
  });

  const today = useMemo(() => {
    const startOfDay = new Date(); startOfDay.setHours(0, 0, 0, 0);
    return events.filter((e) => new Date(e.fired_at) >= startOfDay);
  }, [events]);

  if (!restaurantId) return null;

  const purchases = today.filter((e) => /purchase/i.test(e.event_name)).length;
  const revenue = today.filter((e) => /purchase/i.test(e.event_name))
    .reduce((s, e) => s + Number(e.value_bdt || 0), 0);

  const hasAnyId = !!(pixels?.fb_pixel_id || pixels?.ga_measurement_id || pixels?.gtm_container_id);
  const isOn = pixels?.tracking_active !== false;
  const lastEvent = events[0]?.fired_at ? new Date(events[0].fired_at) : null;

  const supportPhone = (settings as any)?.support_phone || '';
  const supportEmail = (settings as any)?.support_email || '';
  const subject = encodeURIComponent(`Pixel ID update request — ${restaurant?.name || ''}`);
  const body = encodeURIComponent(
    `Hi Admin,\n\nPlease update marketing tracking IDs for my restaurant (${restaurant?.name || ''}).\n\nFacebook Pixel ID: \nGA4 Measurement ID: \nGTM Container ID: \n\nThanks.`,
  );
  const contactHref = supportEmail
    ? `mailto:${supportEmail}?subject=${subject}&body=${body}`
    : supportPhone
      ? `tel:${supportPhone}`
      : '#';

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-lg bg-primary/10 grid place-items-center">
            <Activity className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="font-bold text-sm">Marketing Tracking — Live</h3>
            <p className="text-[11px] text-muted-foreground">
              QR scan, menu view, cart, order — সব Facebook + Google-এ track হচ্ছে। (Pixel ID admin manage করে।)
            </p>
          </div>
        </div>
        <Button size="icon" variant="ghost" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      {/* Masked pixel IDs — read-only */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
        <IdChip label="Facebook Pixel" value={maskId(pixels?.fb_pixel_id)} />
        <IdChip label="GA4 Measurement" value={maskId(pixels?.ga_measurement_id)} />
        <IdChip label="GTM Container" value={maskId(pixels?.gtm_container_id)} />
      </div>

      <div className="flex items-center gap-2 mb-3 flex-wrap">
        {hasAnyId && isOn ? (
          <Badge className="bg-green-500 hover:bg-green-500 gap-1"><CheckCircle2 className="w-3 h-3" /> Tracking active</Badge>
        ) : !hasAnyId ? (
          <Badge variant="outline" className="gap-1"><XCircle className="w-3 h-3" /> No pixel set</Badge>
        ) : (
          <Badge variant="secondary" className="gap-1">Paused by admin</Badge>
        )}
        {lastEvent && (
          <span className="text-[11px] text-muted-foreground">
            Last event: {lastEvent.toLocaleString()}
          </span>
        )}
        <a
          href={contactHref}
          target={contactHref.startsWith('mailto') || contactHref.startsWith('tel') ? undefined : '_blank'}
          rel="noopener noreferrer"
          className="ml-auto"
        >
          <Button size="sm" variant="outline" className="gap-1.5">
            <MessageCircle className="w-3.5 h-3.5" />
            Contact admin to update pixel
          </Button>
        </a>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        <Stat label="Events today" value={today.length} />
        <Stat label="Purchases today" value={purchases} />
        <Stat label="Revenue today" value={`৳${Math.round(revenue).toLocaleString()}`} />
      </div>

      <div className="max-h-56 overflow-y-auto border rounded-lg">
        {events.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground flex flex-col items-center gap-2">
            <Lock className="w-4 h-4" />
            No tracked events yet. QR scan / order হলে এখানে দেখাবে।
          </div>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-muted/40 sticky top-0">
              <tr className="text-left">
                <th className="p-2">When</th>
                <th className="p-2">Event</th>
                <th className="p-2 text-right">Value</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {events.slice(0, 50).map((e) => (
                <tr key={e.id} className="border-t">
                  <td className="p-2 whitespace-nowrap">{new Date(e.fired_at).toLocaleTimeString()}</td>
                  <td className="p-2 font-mono">{e.event_name}</td>
                  <td className="p-2 text-right">{e.value_bdt ? `৳${Math.round(e.value_bdt)}` : ''}</td>
                  <td className="p-2">
                    {e.status === 'success'
                      ? <Badge className="bg-green-500 hover:bg-green-500 text-[10px]">ok</Badge>
                      : <Badge variant="destructive" className="text-[10px]">{e.status}</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="border rounded-lg p-2">
      <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
      <div className="text-lg font-bold">{value}</div>
    </div>
  );
}

function IdChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="border rounded-lg p-2 bg-muted/30">
      <div className="text-[10px] uppercase text-muted-foreground flex items-center gap-1">
        <Lock className="w-2.5 h-2.5" /> {label}
      </div>
      <div className="font-mono text-xs mt-0.5 truncate">{value}</div>
    </div>
  );
}
