import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export interface ReviewRewardRow {
  id: string;
  review_id: string | null;
  code: string;
  discount_percent: number;
  expires_at: string;
  redeemed: boolean;
  redeemed_at: string | null;
  created_at: string;
}

/** Owner-side: list all review-rewards for a restaurant, indexed by review_id. */
export const useRestaurantReviewRewards = (restaurantId?: string) =>
  useQuery({
    queryKey: ['restaurant-review-rewards', restaurantId],
    enabled: !!restaurantId,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase
        .from('review_rewards')
        .select('id, review_id, code, discount_percent, expires_at, redeemed, redeemed_at, created_at')
        .eq('restaurant_id', restaurantId!)
        .order('created_at', { ascending: false })
        .limit(150);
      const rows = (data || []) as ReviewRewardRow[];
      const byReview = new Map<string, ReviewRewardRow>();
      for (const r of rows) if (r.review_id) byReview.set(r.review_id, r);
      return { rows, byReview };
    },
  });

/** Owner-side: redeem a coupon by its code (server-side validates ownership/expiry). */
export const useRedeemReward = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => {
      const { data, error } = await supabase.rpc('redeem_reward_coupon', {
        _code: code,
        _restaurant_id: restaurantId!,
      });
      if (error) throw error;
      const res = data as { success: boolean; error?: string; redeemed_at?: string };
      if (!res?.success) throw new Error(res?.error || 'redeem_failed');
      return res;
    },
    onSuccess: () => {
      toast({ title: '✅ Coupon redeemed' });
      qc.invalidateQueries({ queryKey: ['restaurant-review-rewards', restaurantId] });
    },
    onError: (e: Error) => {
      const msg = e.message === 'already_redeemed' ? 'Already redeemed'
        : e.message === 'expired' ? 'Coupon expired'
        : e.message === 'not_found' ? 'Code not found'
        : e.message;
      toast({ title: 'Redeem failed', description: msg, variant: 'destructive' });
    },
  });
};
