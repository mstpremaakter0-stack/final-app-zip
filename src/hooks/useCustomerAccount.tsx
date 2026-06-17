import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

export interface CustomerUserProfile {
  id: string;
  user_id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  house: string | null;
  road: string | null;
  area: string | null;
  thana: string | null;
  district: string | null;
  postcode: string | null;
  landmark: string | null;
  latitude: number | null;
  longitude: number | null;
  marketing_consent: boolean;
  avatar_url?: string | null;
  security_question?: string | null;
  security_answer_hash?: string | null;
}

export const useCustomerAccount = () => {
  const { user } = useAuth();

  const q = useQuery({
    queryKey: ['customer-user-account', user?.id],
    enabled: !!user?.id,
    staleTime: 60_000,
    refetchInterval: () => (document.visibilityState === 'visible' ? 60_000 + Math.random() * 5_000 : false),
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<CustomerUserProfile | null> => {
      const { data, error } = await (supabase as any)
        .from('customer_user_profiles')
        .select('id, user_id, name, phone, email, house, road, area, thana, district, postcode, landmark, latitude, longitude, marketing_consent, created_at, updated_at, avatar_url, security_question')
        .eq('user_id', user!.id)
        .maybeSingle();
      if (error) throw error;
      if (data) return data as CustomerUserProfile;
      const { data: created, error: insErr } = await (supabase as any)
        .from('customer_user_profiles')
        .insert({ user_id: user!.id, email: user!.email })
        .select('id, user_id, name, phone, email, house, road, area, thana, district, postcode, landmark, latitude, longitude, marketing_consent, created_at, updated_at, avatar_url, security_question')
        .single();
      if (insErr) throw insErr;
      return created as CustomerUserProfile;
    },
  });

  return q;
};

export const useUpdateCustomerAccount = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<CustomerUserProfile>) => {
      if (!user?.id) throw new Error('Not signed in');
      const { error } = await (supabase as any)
        .from('customer_user_profiles')
        .upsert({ user_id: user.id, email: user.email, ...patch }, { onConflict: 'user_id' });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customer-user-account', user?.id] }),
  });
};
