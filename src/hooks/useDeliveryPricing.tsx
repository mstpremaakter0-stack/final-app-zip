import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/* ============ Legacy tier-based pricing (online checkout / admin) ============ */
export interface DeliveryTier {
  id: string;
  min_km: number;
  max_km: number;
  restaurant_charge: number;
  rider_payout: number;
  active: boolean;
  sort_order: number;
}

export function useDeliveryPricingTiers() {
  return useQuery({
    queryKey: ['delivery-pricing-tiers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('delivery_pricing_tiers')
        .select('id, min_km, max_km, restaurant_charge, rider_payout, active, sort_order, created_at, updated_at')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return (data ?? []) as DeliveryTier[];
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function pickTier(tiers: DeliveryTier[], distanceKm: number): DeliveryTier | null {
  const active = tiers.filter((t) => t.active);
  const d = Number(distanceKm) || 0;
  return active.find((t) => d >= Number(t.min_km) && d <= Number(t.max_km))
    ?? active[active.length - 1]
    ?? null;
}

export function useSaveDeliveryTier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<DeliveryTier> & { id?: string }) => {
      const payload = {
        min_km: input.min_km,
        max_km: input.max_km,
        restaurant_charge: input.restaurant_charge,
        rider_payout: input.rider_payout,
        active: input.active ?? true,
        sort_order: input.sort_order ?? 0,
      };
      if (input.id) {
        const { error } = await supabase.from('delivery_pricing_tiers').update(payload).eq('id', input.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('delivery_pricing_tiers').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['delivery-pricing-tiers'] }),
  });
}

export function useDeleteDeliveryTier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('delivery_pricing_tiers').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['delivery-pricing-tiers'] }),
  });
}

/* ============ Phase 2 dynamic pricing (entry portal) ============ */

export type ServiceType = 'food' | 'parcel' | 'bazar' | 'medicine' | 'pickup_drop';

export interface PricingSettings {
  max_delivery_radius_km: number;
  pricing_first_km: number;
  pricing_first_km_flat_fee: number;
  pricing_per_km_after: number;
  peak_hour_enabled: boolean;
  peak_lunch_start: string;
  peak_lunch_end: string;
  peak_dinner_start: string;
  peak_dinner_end: string;
  peak_surge_multiplier: number;
  service_multiplier_food: number;
  service_multiplier_parcel: number;
  service_multiplier_bazar: number;
  service_multiplier_medicine: number;
  service_multiplier_pickup_drop: number;
}

export function usePricingSettings() {
  return useQuery({
    queryKey: ['pricing-settings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('platform_settings')
        .select('max_delivery_radius_km,pricing_first_km,pricing_first_km_flat_fee,pricing_per_km_after,peak_hour_enabled,peak_lunch_start,peak_lunch_end,peak_dinner_start,peak_dinner_end,peak_surge_multiplier,service_multiplier_food,service_multiplier_parcel,service_multiplier_bazar,service_multiplier_medicine,service_multiplier_pickup_drop')
        .eq('id', 1)
        .single();
      if (error) throw error;
      return data as PricingSettings;
    },
    staleTime: 5 * 60 * 1000,
  });
}

function isWithin(now: Date, start: string, end: string) {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const m = now.getHours() * 60 + now.getMinutes();
  return m >= sh * 60 + sm && m <= eh * 60 + em;
}

export interface PricingBreakdown {
  base: number;
  perKm: number;
  serviceMultiplier: number;
  surgeMultiplier: number;
  surgeReason: string | null;
  total: number;
  withinRadius: boolean;
}

export function calculateDeliveryFee(
  s: PricingSettings | undefined,
  serviceType: ServiceType,
  distanceKm: number,
  extras: number = 0,
): PricingBreakdown {
  if (!s) return { base: 0, perKm: 0, serviceMultiplier: 1, surgeMultiplier: 1, surgeReason: null, total: 0, withinRadius: true };
  const d = Math.max(0, Number(distanceKm) || 0);
  const withinRadius = d <= Number(s.max_delivery_radius_km);
  const flatFee = Number(s.pricing_first_km_flat_fee);
  const firstKm = Number(s.pricing_first_km);
  const perKmRate = Number(s.pricing_per_km_after);
  const extraKm = Math.max(0, d - firstKm);
  const base = flatFee;
  const perKm = Math.round(extraKm * perKmRate);
  const sMulMap: Record<ServiceType, number> = {
    food: Number(s.service_multiplier_food),
    parcel: Number(s.service_multiplier_parcel),
    bazar: Number(s.service_multiplier_bazar),
    medicine: Number(s.service_multiplier_medicine),
    pickup_drop: Number(s.service_multiplier_pickup_drop),
  };
  const serviceMultiplier = sMulMap[serviceType] || 1;
  let surgeMultiplier = 1;
  let surgeReason: string | null = null;
  if (s.peak_hour_enabled) {
    const now = new Date();
    if (isWithin(now, s.peak_lunch_start, s.peak_lunch_end)) {
      surgeMultiplier = Number(s.peak_surge_multiplier);
      surgeReason = 'লাঞ্চ পিক';
    } else if (isWithin(now, s.peak_dinner_start, s.peak_dinner_end)) {
      surgeMultiplier = Number(s.peak_surge_multiplier);
      surgeReason = 'ডিনার পিক';
    }
  }
  const total = Math.round(((base + perKm + extras) * serviceMultiplier) * surgeMultiplier);
  return { base, perKm, serviceMultiplier, surgeMultiplier, surgeReason, total, withinRadius };
}
