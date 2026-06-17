import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type Tier = 'free' | 'pro' | 'platinum';
export type TierFeature =
  | 'spin' | 'upsell' | 'reviews' | 'unlimited_menu'
  | 'custom_domain' | 'analytics' | 'lower_fee'
  | 'ai_suggestions' | 'waiter_calls' | 'customer_history'
  | 'gift_cards' | 'winners_ticker'
  | 'analytics_dashboard' | 'expense_tracker' | 'ai_stock_predictor'
  | 'staff_management' | 'inventory_management'
  | 'preorders' | 'reservations' | 'loyalty_program' | 'loyalty_offers_feature'
  | 'memberships' | 'happy_hour' | 'weather_suggestions' | 'tips_collection'
  | 'pos' | 'whatsapp_marketing' | 'churn_winback' | 'hot_zone_map'
  | 'multi_outlet' | 'personalized_offers' | 'voice_alerts' | 'offline_pos'
  | 'birthday_club' | 'welcome_vip' | 'music_vibe'
  | 'online_order' | 'entry_dashboard' | 'rider_wallet_mgmt';

const FREE_MENU_LIMIT = 10;

export type BillingMode = 'subscription' | 'credit';

type FeatureRow = {
  feature_key: string;
  free_enabled: boolean;
  pro_enabled: boolean;
  platinum_enabled: boolean;
  credit_enabled: boolean;
};

export const useRestaurantTier = (restaurantId?: string) => {
  // Phase 1b: tier changes rarely (admin action) — 5 min polling instead of 3 realtime channels
  const { data, isLoading } = useQuery({
    queryKey: ['restaurant-tier', restaurantId],
    enabled: !!restaurantId,
    staleTime: 5 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    refetchInterval: restaurantId ? 5 * 60 * 1000 + Math.floor(Math.random() * 10_000) : false,
    refetchIntervalInBackground: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchOnReconnect: 'always',
    queryFn: async () => {
      // Try the auth-protected restaurants table first (owner / admin context).
      // If RLS blocks it (anon / customer), fall back to the safe public view
      // which now also exposes tier / billing fields for gating.
      let row: { tier: Tier; tier_expires_at: string | null; tier_features_enabled?: boolean; billing_mode?: BillingMode } | null = null;
      const ownerRes = await supabase
        .from('restaurants')
        .select('tier, tier_expires_at, tier_features_enabled, billing_mode')
        .eq('id', restaurantId!)
        .maybeSingle();
      if (ownerRes.data) {
        row = ownerRes.data as any;
      } else {
        const pubRes: any = await (supabase as any)
          .from('restaurants_public')
          .select('tier, tier_expires_at, tier_features_enabled, billing_mode')
          .eq('id', restaurantId!)
          .maybeSingle();
        row = (pubRes.data ?? null) as any;
      }

      const [matrixRes, overrideRes] = await Promise.all([
        (supabase as any).from('tier_feature_matrix').select('feature_key,free_enabled,pro_enabled,platinum_enabled,credit_enabled'),
        (supabase as any)
          .from('restaurant_feature_overrides')
          .select('feature_key, enabled')
          .eq('restaurant_id', restaurantId!),
      ]);

      const billingMode: BillingMode = (row?.billing_mode ?? 'subscription') as BillingMode;
      const enabled = row?.tier_features_enabled ?? true;
      const expired = row?.tier_expires_at && new Date(row.tier_expires_at) < new Date();
      // Pause/expiry only affects subscription mode tier-fallback. Credit mode
      // is governed by credit_enabled column + per-restaurant overrides, so it
      // must NOT be globally forced to "free" when tier_features_enabled=false.
      const subscriptionPaused = billingMode === 'subscription' && (!enabled || expired);
      const effectiveTier: Tier = subscriptionPaused ? 'free' : (row?.tier ?? 'free');

      const matrix = (matrixRes.data ?? []) as FeatureRow[];
      const overrides: Record<string, boolean> = {};
      ((overrideRes.data ?? []) as { feature_key: string; enabled: boolean }[]).forEach((o) => {
        overrides[o.feature_key] = o.enabled;
      });

      return {
        tier: effectiveTier,
        expiresAt: row?.tier_expires_at ?? null,
        billingMode,
        matrix,
        overrides,
      };
    },
  });

  const tier: Tier = data?.tier ?? 'free';
  const billingMode: BillingMode = data?.billingMode ?? 'subscription';

  const hasFeature = (f: TierFeature, defaultWhenNoRow = false): boolean => {
    if (!data) return false;
    if (data.overrides[f] !== undefined) return data.overrides[f];
    const row = data.matrix.find((m) => m.feature_key === f);
    if (!row) return defaultWhenNoRow;
    if (billingMode === 'credit') return row.credit_enabled;
    if (tier === 'free') return row.free_enabled;
    if (tier === 'pro') return row.pro_enabled;
    return row.platinum_enabled;
  };

  return {
    tier,
    expiresAt: data?.expiresAt ?? null,
    billingMode,
    isLoading,
    hasFeature,
    menuLimit: hasFeature('unlimited_menu') ? Infinity : FREE_MENU_LIMIT,
    feePercent: hasFeature('lower_fee') ? 3 : 5,
  };
};

export const TIER_LABEL: Record<Tier, string> = {
  free: 'Free',
  pro: 'Pro ⭐',
  platinum: 'Platinum 💎',
};

export const TIER_COLOR: Record<Tier, string> = {
  free: 'bg-muted text-muted-foreground',
  pro: 'bg-primary/15 text-primary',
  platinum: 'bg-primary/25 text-primary border border-primary/40',
};
