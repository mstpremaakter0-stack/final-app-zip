import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface MembershipTier {
  id: string;
  restaurant_id: string;
  name: string;
  color: string;
  discount_percent: number;
  perks: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface CustomerCard {
  membership_id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_slug: string;
  restaurant_logo: string | null;
  tier_name: string;
  tier_color: string;
  discount_percent: number;
  perks: string | null;
  card_id: string;
  issued_at: string;
  expires_at: string | null;
  is_active: boolean;
}

export interface IssuedMembership {
  id: string;
  restaurant_id: string;
  customer_phone: string;
  tier_id: string;
  member_card_id: string;
  issued_at: string;
  expires_at: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface LeaderRow {
  rank: number;
  masked_phone: string;
  is_me: boolean;
  card_count: number;
  gold_count: number;
  platinum_count: number;
}

export interface SpenderRow {
  rank: number;
  masked_phone: string;
  is_me: boolean;
  total_spent: number;
  order_count: number;
}

// ===== Owner: tiers =====
export const useMembershipTiers = (restaurantId?: string) =>
  useQuery({
    queryKey: ['membership-tiers', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('membership_tiers')
        .select('id, restaurant_id, name, color, discount_percent, perks, sort_order, is_active, created_at, updated_at')
        .eq('restaurant_id', restaurantId!)
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return (data || []) as MembershipTier[];
    },
  });

export const useUpsertTier = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (tier: Partial<MembershipTier> & { name: string; discount_percent: number }) => {
      if (!restaurantId) throw new Error('No restaurant');
      const payload = {
        restaurant_id: restaurantId,
        name: tier.name,
        color: tier.color || '#D4AF37',
        discount_percent: tier.discount_percent,
        perks: tier.perks ?? null,
        sort_order: tier.sort_order ?? 0,
        is_active: tier.is_active ?? true,
      };
      if (tier.id) {
        const { error } = await supabase.from('membership_tiers').update(payload).eq('id', tier.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('membership_tiers').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['membership-tiers', restaurantId] }),
  });
};

export const useDeleteTier = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('membership_tiers').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['membership-tiers', restaurantId] }),
  });
};

// ===== Owner: issued memberships =====
export const useIssuedMemberships = (restaurantId?: string) =>
  useQuery({
    queryKey: ['issued-memberships', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_memberships')
        .select('id, restaurant_id, customer_phone, tier_id, member_card_id, issued_by, issued_at, expires_at, is_active, notes, created_at, updated_at')
        .eq('restaurant_id', restaurantId!)
        .order('issued_at', { ascending: false });
      if (error) throw error;
      return (data || []) as IssuedMembership[];
    },
  });

export const useIssueCard = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { phone: string; tier_id: string; expires_at?: string | null; notes?: string | null }) => {
      if (!restaurantId) throw new Error('No restaurant');
      const { data, error } = await supabase.rpc('issue_membership_card', {
        _restaurant_id: restaurantId,
        _phone: args.phone,
        _tier_id: args.tier_id,
        _expires_at: args.expires_at ?? null,
        _notes: args.notes ?? null,
      });
      if (error) throw error;
      const r = data as { success: boolean; error?: string };
      if (!r?.success) throw new Error(r?.error || 'failed');
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['issued-memberships', restaurantId] }),
  });
};

export const useDeactivateMembership = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('customer_memberships')
        .update({ is_active: false })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['issued-memberships', restaurantId] }),
  });
};

// ===== Owner: top spenders =====
const useTopSpenders = (restaurantId?: string) =>
  useQuery({
    queryKey: ['top-spenders', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_restaurant_top_spenders', {
        _restaurant_id: restaurantId!,
        _viewer_phone: null,
      });
      if (error) throw error;
      return ((data as unknown) || []) as SpenderRow[];
    },
  });

// Owner needs the actual phones (not masked) to issue cards — fetch via orders directly
export const useTopSpendersForOwner = (restaurantId?: string) =>
  useQuery({
    queryKey: ['top-spenders-owner', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('orders')
        .select('total, customer_phone, loyalty_phone, status')
        .eq('restaurant_id', restaurantId!)
        .neq('status', 'cancelled');
      if (error) throw error;
      const map = new Map<string, { phone: string; total: number; orders: number }>();
      for (const o of data || []) {
        const phone = (o.loyalty_phone || o.customer_phone || '').replace(/\D/g, '');
        if (phone.length < 10) continue;
        const cur = map.get(phone) || { phone, total: 0, orders: 0 };
        cur.total += Number(o.total);
        cur.orders += 1;
        map.set(phone, cur);
      }
      return Array.from(map.values())
        .sort((a, b) => b.total - a.total)
        .slice(0, 20);
    },
  });

// ===== Owner: stats =====
export const useOwnerMembershipStats = (restaurantId?: string) =>
  useQuery({
    queryKey: ['owner-membership-stats', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_owner_membership_stats', { _restaurant_id: restaurantId! });
      if (error) throw error;
      return data as { total_members: number; top_customer_masked: string | null; top_customer_spent: number };
    },
  });

// ===== Customer: my cards (across all restaurants) =====
export const useMyMembershipCards = (phone?: string) =>
  useQuery({
    queryKey: ['my-membership-cards', phone],
    enabled: !!phone,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_customer_memberships', { _phone: phone! });
      if (error) throw error;
      return ((data as unknown) || []) as CustomerCard[];
    },
  });

// ===== Customer: leaderboards =====
export const useMembershipLeaderboard = (viewerPhone?: string) =>
  useQuery({
    queryKey: ['membership-leaderboard', viewerPhone || 'anon'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_membership_leaderboard', { _viewer_phone: viewerPhone || null });
      if (error) throw error;
      return ((data as unknown) || []) as LeaderRow[];
    },
  });

export const useRestaurantTopSpenders = (restaurantId?: string, viewerPhone?: string) =>
  useQuery({
    queryKey: ['restaurant-top-spenders', restaurantId, viewerPhone || 'anon'],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_restaurant_top_spenders', {
        _restaurant_id: restaurantId!,
        _viewer_phone: viewerPhone || null,
      });
      if (error) throw error;
      return ((data as unknown) || []) as SpenderRow[];
    },
  });

// ===== Checkout: best discount =====
export const useBestLoyaltyDiscount = (restaurantId?: string, phone?: string) =>
  useQuery({
    queryKey: ['best-loyalty-discount', restaurantId, phone || 'anon'],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_best_loyalty_discount', {
        _restaurant_id: restaurantId!,
        _phone: phone || '',
      });
      if (error) throw error;
      return data as {
        source: 'membership' | 'offer' | 'none';
        discount_percent: number;
        tier_name?: string;
        tier_color?: string;
        card_id?: string;
        offer?: { id?: string; title?: string; discount_percent?: number; min_order_amount?: number; max_discount_amount?: number | null };
      };
    },
  });
