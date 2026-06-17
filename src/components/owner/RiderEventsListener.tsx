import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { announceRiderEvent, stopVoiceAlert } from '@/lib/banglaVoice';
import { useQueryClient } from '@tanstack/react-query';

interface Props { restaurantId: string | undefined }

/**
 * Owner-side listener. Subscribes to rider_order_requests + online_orders
 * for this restaurant and emits voice + toast on accept/reject/pickup/etc.
 */
export function RiderEventsListener({ restaurantId }: Props) {
  const qc = useQueryClient();
  const seenOrderStatus = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    if (!restaurantId) return;

    const ch = supabase
      .channel(`owner-rider-events-${restaurantId}`)
      // rider_order_requests UPDATE — accepted/rejected
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rider_order_requests' }, async (payload: any) => {
        const row = payload.new;
        if (!row || (row.status !== 'accepted' && row.status !== 'rejected')) return;
        // verify this order belongs to our restaurant
        const { data: oo } = await (supabase as any)
          .from('online_orders').select('id, order_code, restaurant_id').eq('id', row.online_order_id).maybeSingle();
        if (!oo || oo.restaurant_id !== restaurantId) return;
        const { data: r } = await (supabase as any)
          .from('riders').select('name').eq('id', row.rider_id).maybeSingle();
        const name = r?.name || 'রাইডার';
        if (row.status === 'accepted') {
          stopVoiceAlert();
          toast.success(`✅ ${name} অর্ডার ${oo.order_code} নিয়েছেন`);
          announceRiderEvent('accepted', name);
        } else {
          toast.warning(`❌ ${name} reject করেছেন · ${oo.order_code}`);
        }
        qc.invalidateQueries({ queryKey: ['order-rider-requests', oo.id] });
        qc.invalidateQueries({ queryKey: ['online-orders'] });
      })
      // online_orders UPDATE — pickup / on_the_way / delivered
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'online_orders', filter: `restaurant_id=eq.${restaurantId}` }, async (payload: any) => {
        const row = payload.new;
        if (!row?.rider_id) return;
        const prev = seenOrderStatus.current.get(row.id);
        seenOrderStatus.current.set(row.id, row.status);
        if (prev === row.status) return;
        if (!['picked_up', 'on_the_way', 'delivered'].includes(row.status)) return;
        const { data: r } = await (supabase as any)
          .from('riders').select('name').eq('id', row.rider_id).maybeSingle();
        const name = r?.name || 'রাইডার';
        const kind = row.status as 'picked_up' | 'on_the_way' | 'delivered';
        toast.success(`🛵 ${name} · ${row.order_code} · ${kind === 'picked_up' ? 'পিকআপ' : kind === 'on_the_way' ? 'পথে' : 'ডেলিভার্ড'}`);
        announceRiderEvent(kind, name);
        qc.invalidateQueries({ queryKey: ['online-orders'] });
      })
      // rider issue reports — SOS
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rider_issue_reports' }, async (payload: any) => {
        const row = payload.new;
        if (!row?.online_order_id) return;
        const { data: oo } = await (supabase as any)
          .from('online_orders').select('id, restaurant_id').eq('id', row.online_order_id).maybeSingle();
        if (!oo || oo.restaurant_id !== restaurantId) return;
        const { data: r } = await (supabase as any)
          .from('riders').select('name').eq('id', row.rider_id).maybeSingle();
        const name = r?.name || 'রাইডার';
        toast.error(`🚨 SOS · ${name} · ${row.category || 'সমস্যা'}`, { duration: 15_000 });
        announceRiderEvent('sos', name, true);
      })
      .subscribe();

    return () => { supabase.removeChannel(ch); };
  }, [restaurantId, qc]);

  return null;
}
