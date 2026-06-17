import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface UpsellRule {
  id: string;
  restaurant_id: string;
  trigger_item_id: string;
  suggested_item_id: string;
  discount_percent: number;
  special_price: number | null;
  is_active: boolean;
  created_at: string;
}

export interface UpsellSuggestion {
  rule_id: string;
  suggested_item_id: string;
  name: string;
  description: string | null;
  image: string | null;
  category: string;
  original_price: number;
  final_price: number;
  discount_percent: number;
  trigger_item_id: string;
  trigger_name: string;
}

export const useUpsellRules = (restaurantId?: string) => {
  return useQuery({
    queryKey: ['upsell-rules', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('upsell_rules')
        .select('id,restaurant_id,trigger_item_id,suggested_item_id,discount_percent,special_price,is_active,created_at')
        .eq('restaurant_id', restaurantId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as UpsellRule[];
    },
  });
};

export const useUpsellSuggestions = (restaurantId?: string, cartItemIds: string[] = []) => {
  return useQuery({
    queryKey: ['upsell-suggestions', restaurantId, cartItemIds.slice().sort().join(',')],
    enabled: !!restaurantId && cartItemIds.length > 0,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_upsell_suggestions', {
        _restaurant_id: restaurantId!,
        _cart_item_ids: cartItemIds,
      });
      if (error) throw error;
      return (data || []) as UpsellSuggestion[];
    },
  });
};

export const useUpsellMutations = (restaurantId?: string) => {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['upsell-rules', restaurantId] });

  const upsert = useMutation({
    mutationFn: async (rule: Partial<UpsellRule> & { trigger_item_id: string; suggested_item_id: string }) => {
      const payload: any = {
        restaurant_id: restaurantId,
        trigger_item_id: rule.trigger_item_id,
        suggested_item_id: rule.suggested_item_id,
        discount_percent: rule.discount_percent ?? 0,
        special_price: rule.special_price ?? null,
        is_active: rule.is_active ?? true,
      };
      if (rule.id) {
        const { error } = await (supabase as any).from('upsell_rules').update(payload).eq('id', rule.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from('upsell_rules').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('upsell_rules').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  const toggle = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await (supabase as any).from('upsell_rules').update({ is_active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: invalidate,
  });

  return { upsert, remove, toggle };
};
