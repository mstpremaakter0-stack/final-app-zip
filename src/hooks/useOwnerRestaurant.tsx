import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import { useEffect, useState } from 'react';

const ACTIVE_OUTLET_KEY = 'flavor_active_outlet_id';

/** All restaurants (outlets) owned by the current user */
export const useOwnerRestaurants = () => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['owner-restaurants', user?.id],
    enabled: !!user,
    staleTime: 10 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('restaurants')
        // NOTE: alert_email / alert_whatsapp are NOT selected here — they are
        // server-protected (revoked from PostgREST). Fetch via the
        // get_my_restaurant_alerts(restaurant_id) RPC when needed.
        .select('id,name,slug,owner_id,logo_url,banner_url,primary_color,tagline,phone,address,vat_number,bkash_number,nagad_number,custom_domain,latitude,longitude,tier,tier_features_enabled,tier_expires_at,billing_mode,spin_enabled,spin_win_rate,spin_auto_verify,preorder_enabled,preorder_lead_minutes,reservation_enabled,reservation_advance_amount,reservation_min_lead_hours,happy_hour_enabled,happy_hour_override,happy_hour_start,happy_hour_end,happy_hour_discount_percent,weather_suggestions_enabled,weather_tagline_cold_bn,weather_tagline_cold_en,weather_tagline_hot_bn,weather_tagline_hot_en,weather_tagline_rainy_bn,weather_tagline_rainy_en,google_place_id,google_review_threshold,google_review_required_for_gift,online_enabled,online_service_radius_km,online_delivery_fee_per_km,online_min_order_amount,online_min_order_enforced,online_platform_fee_percent,online_accept_bkash,online_accept_nagad,online_accept_cod,online_delivery_time_text,online_cover_image,online_categories,created_at')
        .eq('owner_id', user!.id)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data || [];
    },
  });
};

/** Currently selected outlet (single restaurant) — persisted in localStorage */
export const useOwnerRestaurant = () => {
  const { data: outlets, isLoading, ...rest } = useOwnerRestaurants();
  const [activeId, setActiveIdState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(ACTIVE_OUTLET_KEY);
  });

  // Auto-select first outlet if none chosen / stored ID no longer valid
  useEffect(() => {
    if (!outlets || outlets.length === 0) return;
    const valid = activeId && outlets.some((r) => r.id === activeId);
    if (!valid) {
      const fallback = outlets[0].id;
      setActiveIdState(fallback);
      try { localStorage.setItem(ACTIVE_OUTLET_KEY, fallback); } catch { /* ignore */ }
    }
  }, [outlets, activeId]);

  const data = outlets?.find((r) => r.id === activeId) || outlets?.[0] || null;

  return { data, isLoading, ...rest };
};

/** Switch active outlet (refreshes all queries that depend on restaurant.id) */
export const useSwitchOutlet = () => {
  const qc = useQueryClient();
  return (id: string) => {
    try { localStorage.setItem(ACTIVE_OUTLET_KEY, id); } catch { /* ignore */ }
    // Force re-render by invalidating outlets list (triggers useOwnerRestaurant re-eval)
    qc.invalidateQueries({ queryKey: ['owner-restaurants'] });
    // Hard reload is simplest way to ensure ALL hooks pick up new restaurant.id
    if (typeof window !== 'undefined') window.location.reload();
  };
};

/** Create a new outlet for the current owner */
export const useCreateOutlet = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, slug }: { name: string; slug: string }) => {
      if (!user) throw new Error('Not signed in');
      const cleanSlug = slug.toLowerCase().trim().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
      if (!cleanSlug) throw new Error('Invalid slug');
      const { data, error } = await supabase
        .from('restaurants')
        .insert({ name: name.trim(), slug: cleanSlug, owner_id: user.id })
        .select()
        .single();
      if (error) throw error;
      // Auto-switch to new outlet
      try { localStorage.setItem(ACTIVE_OUTLET_KEY, data.id); } catch { /* ignore */ }
      await qc.invalidateQueries({ queryKey: ['owner-restaurants'] });
      return data;
    },
  });
};
