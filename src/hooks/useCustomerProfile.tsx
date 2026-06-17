import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getDeviceId } from '@/lib/customerDevice';

interface ProfileResult {
  success: boolean;
  is_returning: boolean;
  visit_count: number;
  name: string | null;
  profile_id: string;
}

/**
 * Recognises a customer by browser device ID + restaurant.
 * Auto-upserts on mount → updates last_seen + visit_count.
 * Returns whether this is a returning customer.
 */
export const useCustomerProfile = (restaurantId: string | null | undefined) => {
  const [deviceId] = useState<string>(() => getDeviceId());
  const [profile, setProfile] = useState<ProfileResult | null>(null);

  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.rpc('upsert_customer_profile', {
        _device_id: deviceId,
        _restaurant_id: restaurantId,
      });
      if (!cancelled && data) setProfile(data as unknown as ProfileResult);
    })();
    return () => { cancelled = true; };
  }, [restaurantId, deviceId]);

  return { deviceId, profile };
};

/** Past orders + reviews for THIS device at THIS restaurant only.
 *  Uses a SECURITY DEFINER RPC so anon customers can read their own
 *  orders without a broad SELECT policy on the orders table.
 */
export const useCustomerHistory = (restaurantId: string | null | undefined) => {
  const deviceId = getDeviceId();

  return useQuery({
    queryKey: ['customer-history', restaurantId, deviceId],
    enabled: !!restaurantId,
    queryFn: async () => {
      // Use original 3-param signature: (_restaurant_id uuid, _device_id text, _phone text)
      const { data, error } = await (supabase as any).rpc('get_customer_history', {
        _restaurant_id: restaurantId!,
        _device_id: deviceId,
        _phone: getStoredCustomerPhone() || null,
      });
      if (error) throw error;
      const result = data as { orders: any[]; reviews: any[] } | null;
      return {
        orders: result?.orders || [],
        reviews: result?.reviews || [],
      };
    },
  });
};

/* Stored phone (localStorage, per-user) — used by LoyaltyRedeem & CustomerReview */
import { userKey } from '@/lib/userScope';
const PHONE_BASE = 'flavor_customer_phone';
export function getStoredCustomerPhone(): string {
  try { return localStorage.getItem(userKey(PHONE_BASE)) || ''; } catch { return ''; }
}
export function setStoredCustomerPhone(p: string) {
  try { localStorage.setItem(userKey(PHONE_BASE), p); } catch { /* ignore */ }
}
