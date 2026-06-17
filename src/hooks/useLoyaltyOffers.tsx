import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { fetchCached, purgeEdgeLoyaltyCache } from '@/lib/edgeCache';

export interface LoyaltyOffer {
  id: string;
  restaurant_id: string;
  title: string;
  description: string | null;
  discount_percent: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  start_at: string | null;
  end_at: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ActiveLoyaltyOffer {
  success: boolean;
  id?: string;
  title?: string;
  description?: string | null;
  discount_percent?: number;
  min_order_amount?: number;
  max_discount_amount?: number | null;
  start_at?: string | null;
  end_at?: string | null;
  error?: string;
}

/** Owner: list all offers for a restaurant */
export const useLoyaltyOffers = (restaurantId?: string) =>
  useQuery({
    queryKey: ['loyalty-offers', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('loyalty_offers')
        .select('id, restaurant_id, title, description, discount_percent, min_order_amount, max_discount_amount, start_at, end_at, is_active, created_at, updated_at')
        .eq('restaurant_id', restaurantId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as LoyaltyOffer[];
    },
  });

/** Customer: fetch best active offer for a restaurant (public, edge-cached) */
export const useActiveLoyaltyOffer = (restaurantId?: string) =>
  useQuery({
    queryKey: ['active-loyalty-offer', restaurantId],
    enabled: !!restaurantId,
    staleTime: 60_000,
    queryFn: async () => {
      // Edge function provides FRESH/STALE-SWR/ETag caching + recorded metrics.
      try {
        const res = await fetchCached('loyalty-cached', { restaurant_id: restaurantId! });
        if (!res.ok) throw new Error(`status ${res.status}`);
        const json = await res.json();
        return (json?.offer ?? { success: false }) as ActiveLoyaltyOffer;
      } catch {
        // Fallback to direct RPC if edge function is unavailable
        const { data, error } = await supabase.rpc('get_active_loyalty_offer', {
          _restaurant_id: restaurantId!,
        });
        if (error) throw error;
        return data as unknown as ActiveLoyaltyOffer;
      }
    },
  });

/** Owner: create / update / delete */
export const useSaveLoyaltyOffer = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (offer: Partial<LoyaltyOffer> & { id?: string }) => {
      if (!restaurantId) throw new Error('No restaurant');
      if (offer.id) {
        const { error } = await supabase
          .from('loyalty_offers')
          .update({
            title: offer.title,
            description: offer.description,
            discount_percent: offer.discount_percent,
            min_order_amount: offer.min_order_amount,
            max_discount_amount: offer.max_discount_amount,
            start_at: offer.start_at,
            end_at: offer.end_at,
            is_active: offer.is_active,
          })
          .eq('id', offer.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('loyalty_offers').insert({
          restaurant_id: restaurantId,
          title: offer.title || 'Loyalty discount',
          description: offer.description ?? null,
          discount_percent: offer.discount_percent ?? 5,
          min_order_amount: offer.min_order_amount ?? 0,
          max_discount_amount: offer.max_discount_amount ?? null,
          start_at: offer.start_at ?? null,
          end_at: offer.end_at ?? null,
          is_active: offer.is_active ?? true,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['loyalty-offers', restaurantId] });
      qc.invalidateQueries({ queryKey: ['active-loyalty-offer', restaurantId] });
      purgeEdgeLoyaltyCache(restaurantId);
      toast({ title: '✅ Offer save হয়েছে' });
    },
    onError: (e: Error) =>
      toast({ title: 'Save failed', description: e.message, variant: 'destructive' }),
  });
};

export const useDeleteLoyaltyOffer = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('loyalty_offers').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['loyalty-offers', restaurantId] });
      qc.invalidateQueries({ queryKey: ['active-loyalty-offer', restaurantId] });
      purgeEdgeLoyaltyCache(restaurantId);
      toast({ title: '🗑️ Offer delete হয়েছে' });
    },
    onError: (e: Error) =>
      toast({ title: 'Delete failed', description: e.message, variant: 'destructive' }),
  });
};

/** Compute discount amount for a given subtotal & offer */
export const computeOfferDiscount = (
  subtotal: number,
  offer: ActiveLoyaltyOffer | null | undefined
): number => {
  if (!offer?.success || !offer.discount_percent) return 0;
  if (subtotal < (offer.min_order_amount ?? 0)) return 0;
  const raw = (subtotal * offer.discount_percent) / 100;
  const cap = offer.max_discount_amount ?? null;
  const final = cap && cap > 0 ? Math.min(raw, cap) : raw;
  return Math.round(final * 100) / 100;
};

/** Super admin: usage log */
export interface LoyaltyOfferLogRow {
  offer_id: string;
  title: string;
  discount_percent: number;
  is_active: boolean;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_slug: string;
  created_at: string;
  use_count: number;
  total_discount: number;
  unique_customers: number;
}

export const useAdminLoyaltyOffersLog = () =>
  useQuery({
    queryKey: ['admin-loyalty-offers-log'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_loyalty_offers_log');
      if (error) throw error;
      const res = data as unknown as { success: boolean; offers?: LoyaltyOfferLogRow[]; error?: string };
      if (!res.success) throw new Error(res.error || 'Failed');
      return res.offers || [];
    },
  });
