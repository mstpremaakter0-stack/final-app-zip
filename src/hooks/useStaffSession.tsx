import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getStaffSession, setStaffSession, clearStaffSession, StaffSession } from '@/lib/staffSession';

// PIN-only staff session — no Supabase auth required.
export const useStaffSession = () => {
  const [session, setSession] = useState<StaffSession | null>(getStaffSession());

  const verifyPinWithSlug = async (
    slug: string,
    pin: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!slug.trim() || pin.length < 4) return { success: false, error: 'invalid_input' };
    const { data, error } = await (supabase as any).rpc('staff_verify_pin', {
      _slug: slug.trim(),
      _pin: pin,
    });
    if (error) return { success: false, error: error.message };
    if (!data?.success) return { success: false, error: data?.error || 'invalid_pin' };
    const s: StaffSession = {
      staff_id: data.staff_id,
      pin,
      name: data.name,
      staff_role: data.staff_role,
      restaurant_id: data.restaurant_id,
      restaurant_name: data.restaurant_name,
      restaurant_slug: data.restaurant_slug,
      primary_color: data.primary_color,
    };
    setStaffSession(s);
    setSession(s);
    return { success: true };
  };

  const logout = () => {
    clearStaffSession();
    setSession(null);
  };

  return { session, verifyPinWithSlug, logout };
};
