import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

export interface CustomerAddress {
  id: string;
  user_id: string;
  label: string;
  customer_name: string | null;
  phone: string | null;
  house: string | null;
  road: string | null;
  area: string | null;
  thana: string | null;
  district: string | null;
  postcode: string | null;
  landmark: string | null;
  latitude: number | null;
  longitude: number | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export const useCustomerAddresses = () => {
  const { user } = useAuth();

  const q = useQuery({
    queryKey: ['customer-addresses', user?.id],
    enabled: !!user?.id,
    staleTime: 60_000,
    refetchInterval: () => (document.visibilityState === 'visible' ? 60_000 + Math.random() * 5_000 : false),
    refetchOnWindowFocus: true,
    queryFn: async (): Promise<CustomerAddress[]> => {
      const { data, error } = await (supabase as any)
        .from('customer_addresses')
        .select('id, user_id, label, customer_name, phone, house, road, area, thana, district, postcode, landmark, latitude, longitude, is_default, created_at, updated_at')
        .eq('user_id', user!.id)
        .order('is_default', { ascending: false })
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data || []) as CustomerAddress[];
    },
  });

  return q;
};

export const useSaveAddress = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<CustomerAddress> & { id?: string }) => {
      if (!user?.id) throw new Error('Not signed in');
      const row = { ...input, user_id: user.id };
      if (input.id) {
        const { error } = await (supabase as any)
          .from('customer_addresses')
          .update(row)
          .eq('id', input.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any)
          .from('customer_addresses')
          .insert(row);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customer-addresses', user?.id] }),
  });
};

export const useDeleteAddress = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from('customer_addresses')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customer-addresses', user?.id] }),
  });
};

export const useSetDefaultAddress = () => {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from('customer_addresses')
        .update({ is_default: true })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['customer-addresses', user?.id] }),
  });
};
