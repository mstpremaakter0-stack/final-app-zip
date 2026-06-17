import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type BogoRule = {
  id: string;
  restaurant_id: string;
  trigger_item_id: string;
  free_item_id: string;
  trigger_quantity: number;
  discount_percent: number;
  is_active: boolean;
  created_at: string;
  trigger_item?: { id: string; name: string; price: number; image: string | null };
  free_item?: { id: string; name: string; price: number; image: string | null };
};

export const useBogoRules = (restaurantId?: string) =>
  useQuery({
    queryKey: ['bogo-rules', restaurantId],
    enabled: !!restaurantId,
    queryFn: async (): Promise<BogoRule[]> => {
      const { data, error } = await (supabase as any)
        .from('bogo_rules')
        .select('*, trigger_item:menu_items!bogo_rules_trigger_item_id_fkey(id,name,price,image), free_item:menu_items!bogo_rules_free_item_id_fkey(id,name,price,image)')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data as BogoRule[]) || [];
    },
  });

export const useActiveBogoRules = (restaurantId?: string) =>
  useQuery({
    queryKey: ['bogo-rules-active', restaurantId],
    enabled: !!restaurantId,
    queryFn: async (): Promise<BogoRule[]> => {
      const { data, error } = await (supabase as any)
        .from('bogo_rules')
        .select('*, free_item:menu_items!bogo_rules_free_item_id_fkey(id,name,price,image)')
        .eq('restaurant_id', restaurantId)
        .eq('is_active', true);
      if (error) throw error;
      return (data as BogoRule[]) || [];
    },
  });

export const useSaveBogoRule = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (rule: Partial<BogoRule> & { restaurant_id: string }) => {
      if (rule.id) {
        const { error } = await (supabase as any).from('bogo_rules').update({
          trigger_item_id: rule.trigger_item_id,
          free_item_id: rule.free_item_id,
          trigger_quantity: rule.trigger_quantity,
          discount_percent: rule.discount_percent,
          is_active: rule.is_active,
        }).eq('id', rule.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('bogo_rules').insert({
          restaurant_id: rule.restaurant_id,
          trigger_item_id: rule.trigger_item_id,
          free_item_id: rule.free_item_id,
          trigger_quantity: rule.trigger_quantity ?? 1,
          discount_percent: rule.discount_percent ?? 100,
          is_active: rule.is_active ?? true,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bogo-rules', restaurantId] }),
  });
};

export const useDeleteBogoRule = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('bogo_rules').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bogo-rules', restaurantId] }),
  });
};
