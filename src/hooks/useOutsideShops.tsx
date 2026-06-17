import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface OutsideShop {
  id: string;
  entry_user_id: string;
  shop_name: string;
  shop_phone: string | null;
  pickup_address: string;
  category: string;
  notes: string | null;
  is_active: boolean;
}

export function useOutsideShops(entryUserId: string | undefined, category?: string) {
  return useQuery({
    queryKey: ['outside-shops', entryUserId, category],
    enabled: !!entryUserId,
    queryFn: async () => {
      let q = supabase.from('entry_outside_shops').select('id, entry_user_id, shop_name, shop_phone, pickup_address, category, notes, is_active, created_at, updated_at')
        .eq('entry_user_id', entryUserId!).eq('is_active', true).order('shop_name');
      if (category) q = q.eq('category', category);
      const { data, error } = await q;
      if (error) throw error;
      return data as OutsideShop[];
    },
  });
}

export function useAddOutsideShop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Omit<OutsideShop, 'id' | 'is_active'>) => {
      const { data, error } = await supabase.from('entry_outside_shops')
        .insert({ ...input, is_active: true }).select().single();
      if (error) throw error;
      return data as OutsideShop;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['outside-shops'] }),
  });
}

export function useDeleteOutsideShop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('entry_outside_shops')
        .update({ is_active: false }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['outside-shops'] }),
  });
}
