import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getDeviceId } from '@/lib/customerDevice';

export interface ActiveReward {
  id: string;
  code: string;
  discount_percent: number;
  expires_at: string;
  source: 'review' | 'spin' | 'survey';
  prize_label?: string;
}

/**
 * Returns all unredeemed, unexpired rewards belonging to this device/phone for a restaurant.
 * Sources:
 *  - review_rewards (device_id bound, public-readable via RPC)
 *  - surprise_coupons (device_id bound — survey & gift rewards)
 *  - spin_results with status='verified' (phone bound)
 */
export const useActiveRewards = (restaurantId?: string, phone?: string) =>
  useQuery({
    queryKey: ['active-rewards', restaurantId, phone || 'anon'],
    enabled: !!restaurantId,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<ActiveReward[]> => {
      const deviceId = getDeviceId();
      const out: ActiveReward[] = [];

      // 1. Review-reward coupons (device-bound) — via SECURITY DEFINER RPC
      const { data: rr } = await (supabase as any).rpc('get_active_review_rewards', {
        _restaurant_id: restaurantId!,
        _device_id: deviceId,
      });
      (rr || []).forEach((r: any) => out.push({
        id: r.id,
        code: r.code,
        discount_percent: Number(r.discount_percent),
        expires_at: r.expires_at,
        source: 'review',
      }));

      // 2. Survey / Gift coupons (device-bound, from surprise_coupons table)
      const { data: sc } = await (supabase as any)
        .from('surprise_coupons')
        .select('id, code, discount_percent, expires_at, source, reward_label')
        .eq('restaurant_id', restaurantId!)
        .eq('device_id', deviceId)
        .eq('is_redeemed', false)
        .gt('expires_at', new Date().toISOString())
        .gt('discount_percent', 0)
        .order('created_at', { ascending: false })
        .limit(5);
      (sc || []).forEach((s: any) => out.push({
        id: s.id,
        code: s.code,
        discount_percent: Number(s.discount_percent),
        expires_at: s.expires_at,
        source: (s.source as 'survey') || 'survey',
        prize_label: s.reward_label,
      }));

      // 3. Spin prizes (phone-bound, verified-only, percent-type)
      if (phone && phone.replace(/\D/g, '').length >= 10) {
        const { data: sp } = await supabase
          .from('spin_results')
          .select('id, prize_label, prize_type, prize_value, status, created_at, redeemed_at')
          .eq('restaurant_id', restaurantId!)
          .eq('customer_phone', phone)
          .eq('status', 'verified')
          .is('redeemed_at', null)
          .order('created_at', { ascending: false })
          .limit(5);
        (sp || []).forEach((s) => {
          if ((s.prize_type === 'discount_pct' || s.prize_type === 'discount_percent') && Number(s.prize_value) > 0) {
            out.push({
              id: s.id,
              code: `SPIN-${s.id.slice(0, 6).toUpperCase()}`,
              discount_percent: Number(s.prize_value),
              expires_at: new Date(new Date(s.created_at).getTime() + 30 * 24 * 3600 * 1000).toISOString(),
              source: 'spin',
              prize_label: s.prize_label,
            });
          }
        });
      }

      return out;
    },
  });
