import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { toast } from 'sonner';

export function useRestaurantOnlineReviews(restaurantId?: string) {
  return useQuery({
    queryKey: ['online-reviews', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      // Public lookup via SECURITY DEFINER RPC — base table is locked down.
      const { data, error } = await (supabase as any).rpc('online_order_reviews_for_restaurant', {
        _restaurant_id: restaurantId,
        _limit: 50,
      });
      if (error) throw error;
      return (data || []) as any[];
    },
  });
}

export function useRestaurantRatingSummary(restaurantId?: string) {
  return useQuery({
    queryKey: ['online-rating-summary', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('online_order_reviews_for_restaurant', {
        _restaurant_id: restaurantId,
        _limit: 200,
      });
      if (error) throw error;
      const arr = (data || []) as { rating: number }[];
      const count = arr.length;
      const avg = count ? arr.reduce((s, r) => s + Number(r.rating || 0), 0) / count : 0;
      return { count, avg: Math.round(avg * 10) / 10 };
    },
  });
}

export function useMyReviewForOrder(orderId?: string) {
  return useQuery({
    queryKey: ['my-review', orderId],
    enabled: !!orderId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('online_order_reviews')
        .select('id, online_order_id, user_id, restaurant_id, rating, comment, created_at, photo_urls, food_names, updated_at, rider_rating, rider_comment, food_quality, packaging, portion, value, reviewer_ip, fraud_flagged, fraud_reason, hidden')
        .eq('online_order_id', orderId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

/**
 * All delivered orders by the logged-in customer, grouped per restaurant,
 * each with its current review (if any). Powers the "আমার রিভিউ" page.
 */
export function useMyReviewableOrders() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['my-reviewable-orders', user?.id ?? 'guest'],
    queryFn: async () => {
      const { getRecentOrderCodes } = await import('@/lib/customerOrderHistory');
      const { getStoredCustomerPhone } = await import('@/hooks/useCustomerProfile');
      const { getCustomerAccount } = await import('@/lib/customerAccount');
      const codes = getRecentOrderCodes();
      const storedPhone = getStoredCustomerPhone();
      const accountPhone = getCustomerAccount()?.phone || '';
      let profilePhone = '';

      if (user?.id) {
        const { data } = await (supabase as any)
          .from('customer_user_profiles')
          .select('phone')
          .eq('user_id', user.id)
          .maybeSingle();
        profilePhone = data?.phone || '';
      }

      const phones = Array.from(
        new Set([storedPhone, accountPhone, profilePhone].map((p) => String(p || '').trim()).filter(Boolean)),
      );

      const baseSelect = 'id, order_code, restaurant_id, customer_phone, items, total, status, created_at, rider_id, restaurants(name, logo_url, slug), riders(name)';
      const statuses = ['delivered', 'picked_up'];

      const queries: Promise<any>[] = [];
      // Primary: by logged-in user_id (works across devices/browsers)
      if (user?.id) {
        queries.push(
          (supabase as any)
            .from('online_orders')
            .select(baseSelect)
            .eq('user_id', user.id)
            .in('status', statuses)
            .limit(200),
        );
      }
      if (codes.length) {
        queries.push(
          (supabase as any)
            .from('online_orders')
            .select(baseSelect)
            .in('order_code', codes)
            .in('status', statuses)
            .limit(100),
        );
      }
      phones.forEach((phone) => {
        queries.push(
          (supabase as any)
            .from('online_orders')
            .select(baseSelect)
            .eq('customer_phone', phone)
            .in('status', statuses)
            .limit(100),
        );
      });
      if (!queries.length) return [];

      const results = await Promise.all(queries);
      const seen = new Set<string>();
      const list: any[] = [];
      for (const r of results) {
        if (r.error) throw r.error;
        for (const row of (r.data || [])) {
          if (seen.has(row.id)) continue;
          seen.add(row.id);
          list.push(row);
        }
      }
      list.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
      if (!list.length) return [];

      const ids = list.map((o) => o.id);
      const { data: reviews } = await (supabase as any)
        .from('online_order_reviews')
        .select('id, online_order_id, user_id, restaurant_id, rating, comment, created_at, photo_urls, food_names, updated_at, rider_rating, rider_comment, food_quality, packaging, portion, value, reviewer_ip, fraud_flagged, fraud_reason, hidden')
        .in('online_order_id', ids);
      const map = new Map<string, any>();
      (reviews || []).forEach((r: any) => map.set(r.online_order_id, r));

      return list.map((o) => ({ ...o, review: map.get(o.id) || null }));
    },
  });
}

/**
 * Full order history for the logged-in customer — every online order linked
 * to their account, regardless of status. Powers the "My Orders" list in the
 * account page so history survives across devices and localStorage clears.
 */
export function useMyOnlineOrders() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['my-online-orders', user?.id ?? 'guest'],
    // Run for both logged-in users AND guests (phone-only session)
    queryFn: async () => {
      const { getStoredCustomerPhone } = await import('@/hooks/useCustomerProfile');
      const { getRecentOrderCodes } = await import('@/lib/customerOrderHistory');

      const storedPhone = getStoredCustomerPhone();
      const recentCodes = getRecentOrderCodes();

      const filters: string[] = [];
      if (user?.id) filters.push(`user_id.eq.${user.id}`);
      if (storedPhone) filters.push(`customer_phone.eq.${storedPhone}`);

      // Fetch rows matching user_id OR phone
      const rows: any[] = [];
      if (filters.length > 0) {
        const { data, error } = await (supabase as any)
          .from('online_orders')
          .select('id, order_code, restaurant_id, items, total, status, created_at, fulfillment_type, restaurants(name, logo_url, slug)')
          .or(filters.join(','))
          .order('created_at', { ascending: false })
          .limit(200);
        if (!error && data) rows.push(...data);
      }

      // Also supplement with any localStorage codes not already in the list
      if (recentCodes.length > 0) {
        const foundCodes = new Set(rows.map((r: any) => r.order_code));
        const missing = recentCodes.filter((c) => !foundCodes.has(c));
        if (missing.length > 0) {
          const { data: extra } = await (supabase as any)
            .from('online_orders')
            .select('id, order_code, restaurant_id, items, total, status, created_at, fulfillment_type, restaurants(name, logo_url, slug)')
            .in('order_code', missing.slice(0, 50))
            .order('created_at', { ascending: false });
          if (extra) rows.push(...extra);
        }
      }

      // Deduplicate by order_code, sort by created_at desc
      const seen = new Set<string>();
      const deduped = rows.filter((r: any) => {
        if (seen.has(r.order_code)) return false;
        seen.add(r.order_code);
        return true;
      });
      deduped.sort((a: any, b: any) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      return deduped as any[];
    },
  });
}

export function useSubmitOnlineReview() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      orderId,
      restaurantId,
      rating,
      comment,
      photoUrls,
      foodNames,
      riderRating,
      riderComment,
    }: {
      orderId: string;
      restaurantId: string;
      rating: number;
      comment?: string;
      photoUrls?: string[];
      foodNames?: string[];
      riderRating?: number | null;
      riderComment?: string | null;
    }) => {
      const payload: any = {
        online_order_id: orderId,
        user_id: user?.id ?? null,
        restaurant_id: restaurantId,
        rating,
        comment: comment || null,
        photo_urls: (photoUrls || []).slice(0, 5),
        food_names: foodNames || [],
        rider_rating: riderRating ?? null,
        rider_comment: riderComment ?? null,
      };
      const { error } = await (supabase as any)
        .from('online_order_reviews')
        .upsert(payload, { onConflict: 'online_order_id' });
      if (error) throw error;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['online-reviews', vars.restaurantId] });
      qc.invalidateQueries({ queryKey: ['online-rating-summary', vars.restaurantId] });
      qc.invalidateQueries({ queryKey: ['my-review', vars.orderId] });
      qc.invalidateQueries({ queryKey: ['my-reviewable-orders'] });
      toast.success('🌟 ধন্যবাদ! আপনার রিভিউ সংরক্ষিত হয়েছে');
    },
    onError: (e: any) => toast.error(e.message || 'রিভিউ সেভ হয়নি'),
  });
}

/**
 * Upload up to 5 review photos to the public `review-photos` bucket.
 * Returns the public URLs.
 */
export function useUploadReviewPhotos() {
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ files, orderId }: { files: File[]; orderId: string }) => {
      const folder = user?.id || 'guest';
      const out: string[] = [];
      for (const f of files.slice(0, 5)) {
        const ext = (f.name.split('.').pop() || 'jpg').toLowerCase();
        const path = `${folder}/${orderId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error } = await supabase.storage.from('review-photos').upload(path, f, {
          cacheControl: '3600',
          upsert: false,
          contentType: f.type || 'image/jpeg',
        });
        if (error) throw error;
        const { data } = supabase.storage.from('review-photos').getPublicUrl(path);
        out.push(data.publicUrl);
      }
      return out;
    },
  });
}
