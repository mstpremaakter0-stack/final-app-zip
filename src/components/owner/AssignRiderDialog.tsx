import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Bike, MapPin, Phone, Sparkles, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onClose: () => void;
  order: any;
}

const haversineKm = (a: [number, number], b: [number, number]) => {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const la1 = (a[0] * Math.PI) / 180;
  const la2 = (b[0] * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

export function AssignRiderDialog({ open, onClose, order }: Props) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);

  const { data: riders = [] } = useQuery({
    queryKey: ['assign-online-riders'],
    enabled: open,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('riders')
        .select('id, name, phone, is_online, current_lat, current_lng, max_concurrent, total_deliveries, user_id')
        .eq('is_active', true)
        .eq('verification_status', 'approved')
        .order('is_online', { ascending: false });
      return data || [];
    },
  });

  const { data: rest } = useQuery({
    queryKey: ['assign-rest-loc', order?.restaurant_id],
    enabled: open && !!order?.restaurant_id,
    queryFn: async () => {
      const { data } = await supabase
        .from('restaurants')
        .select('latitude, longitude')
        .eq('id', order.restaurant_id)
        .maybeSingle();
      return data;
    },
  });

  const restLat = Number(
    order?.restaurant_lat ?? order?.pickup_lat ?? rest?.latitude ?? order?.service_details?.pickup_lat
  ) || null;
  const restLng = Number(
    order?.restaurant_lng ?? order?.pickup_lng ?? rest?.longitude ?? order?.service_details?.pickup_lng
  ) || null;

  const sorted = [...riders].sort((a: any, b: any) => {
    if (a.is_online !== b.is_online) return a.is_online ? -1 : 1;
    if (restLat && restLng && a.current_lat && b.current_lat) {
      const da = haversineKm([restLat, restLng], [a.current_lat, a.current_lng]);
      const db = haversineKm([restLat, restLng], [b.current_lat, b.current_lng]);
      return da - db;
    }
    return 0;
  });

  const pushToRider = async (userId: string, riderName: string) => {
    try {
      await supabase.functions.invoke('send-push-notification', {
        body: {
          user_ids: [userId],
          title: '🛵 নতুন ডেলিভারি অর্ডার',
          body: `অর্ডার ${order.order_code} · ${order.customer_name || ''} · এখনই দেখুন`,
          url: '/rider/dashboard',
        },
      });
      void riderName;
    } catch { /* ignore */ }
  };

  const smartDispatch = async () => {
    if (order?.status === 'pending') {
      toast.error('অর্ডার আগে Confirm করুন, তারপর Rider ডাকুন');
      return;
    }
    setBusy('smart');
    try {
      const { data, error } = await (supabase as any).rpc('assign_online_order_to_rider', { p_order_id: order.id });
      if (error) throw error;
      const res = data as any;
      if (!res?.ok) {
        const msg = res?.message
          || (res?.reason === 'not_confirmed' ? 'অর্ডার আগে Confirm করুন'
            : res?.reason === 'no_riders_available' ? 'কোনো Rider Available নাই, আবার Try করুন।'
            : res?.reason === 'already_pending' ? 'রাইডার কে ইতিমধ্যে request পাঠানো হয়েছে'
            : 'Dispatch ব্যর্থ');
        toast.error(msg);
        return;
      }
      const rid = res?.rider_id;
      toast.success(`🛵 ${res?.rider_name || 'রাইডার'} কে request পাঠানো হয়েছে · ${res?.distance_km?.toFixed?.(1) || ''} km`);
      if (rid) {
        const r = sorted.find((x: any) => x.id === rid);
        if (r?.user_id) pushToRider(r.user_id, r.name);
      }
      qc.invalidateQueries({ queryKey: ['online-orders'] });
      qc.invalidateQueries({ queryKey: ['order-rider-requests', order.id] });
      onClose();
    } catch (e: any) {
      toast.error(e.message || 'Smart dispatch ব্যর্থ');
    } finally { setBusy(null); }
  };

  const forceAssign = async (r: any) => {
    setBusy(r.id);
    try {
      const { error } = await (supabase as any).rpc('dispatch_order_to_specific_rider', {
        p_order_id: order.id,
        p_rider_id: r.id,
      });
      if (error) throw error;
      await pushToRider(r.user_id, r.name);
      toast.success(`🛵 ${r.name} কে পাঠানো হয়েছে`);
      qc.invalidateQueries({ queryKey: ['online-orders'] });
      qc.invalidateQueries({ queryKey: ['order-rider-requests', order.id] });
      onClose();
    } catch (e: any) {
      toast.error(e.message || 'Assign ব্যর্থ');
    } finally { setBusy(null); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Bike className="w-4 h-4 text-primary" /> রাইডার assign করুন</DialogTitle>
        </DialogHeader>

        <div className="space-y-2">
          <Button onClick={smartDispatch} disabled={busy === 'smart'} className="w-full gap-2">
            <Sparkles className="w-4 h-4" /> {busy === 'smart' ? 'খোঁজা হচ্ছে...' : '⚡ স্মার্ট dispatch (auto nearest)'}
          </Button>

          <div className="text-xs font-semibold text-muted-foreground pt-2">অথবা নির্দিষ্ট রাইডার বেছে নিন:</div>

          <div className="max-h-72 overflow-auto space-y-1.5">
            {sorted.length === 0 && (
              <div className="text-xs text-muted-foreground bg-muted/50 rounded p-3 text-center">কোনো রাইডার পাওয়া যায়নি</div>
            )}
            {sorted.map((r: any) => {
              const dist = restLat && restLng && r.current_lat && r.current_lng
                ? haversineKm([restLat, restLng], [r.current_lat, r.current_lng]).toFixed(1) + ' km'
                : null;
              return (
                <div key={r.id} className={`flex items-center justify-between gap-2 p-2 rounded-lg border text-xs ${r.is_online ? 'border-green-500/40 bg-green-500/5' : 'border-border bg-muted/30 opacity-70'}`}>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold flex items-center gap-1 truncate">
                      <span className={`w-2 h-2 rounded-full ${r.is_online ? 'bg-green-500 animate-pulse' : 'bg-zinc-400'}`} />
                      {r.name}
                      {dist && <span className="text-[10px] font-normal text-muted-foreground flex items-center gap-0.5"><MapPin className="w-2.5 h-2.5" />{dist}</span>}
                    </div>
                    <div className="text-[10px] text-muted-foreground">{r.total_deliveries} ডেলিভারি · max {r.max_concurrent}</div>
                  </div>
                  <a href={`tel:${r.phone}`} className="p-1.5 rounded hover:bg-muted"><Phone className="w-3.5 h-3.5" /></a>
                  <Button size="sm" disabled={busy === r.id || !r.is_online} onClick={() => forceAssign(r)} className="h-7 text-[11px]">
                    {busy === r.id ? '...' : 'পাঠান'}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="gap-1"><RefreshCw className="w-3 h-3" /> বন্ধ</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
