import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type ComboItem = {
  id?: string;
  combo_id?: string;
  menu_item_id: string;
  quantity: number;
  menu_item?: { id: string; name: string; price: number; image: string | null };
};

export type Combo = {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  image: string | null;
  special_price: number;
  is_active: boolean;
  created_at: string;
  combo_items?: ComboItem[];
};

const COMBO_COLS = 'id, restaurant_id, name, description, image, special_price, is_active, created_at, combo_items:combo_deal_items(id,combo_id,menu_item_id,quantity,menu_item:menu_items(id,name,price,image))';

export const useCombos = (restaurantId?: string) =>
  useQuery({
    queryKey: ['combos', restaurantId],
    enabled: !!restaurantId,
    queryFn: async (): Promise<Combo[]> => {
      const { data, error } = await (supabase as any)
        .from('combo_deals')
        .select(COMBO_COLS)
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data as Combo[]) || [];
    },
  });

export const useActiveCombos = (restaurantId?: string) =>
  useQuery({
    queryKey: ['combos-active', restaurantId],
    enabled: !!restaurantId,
    staleTime: 2 * 60 * 1000,
    refetchOnMount: false,
    queryFn: async (): Promise<Combo[]> => {
      const { data, error } = await (supabase as any)
        .from('combo_deals')
        .select(COMBO_COLS)
        .eq('restaurant_id', restaurantId)
        .eq('is_active', true);
      if (error) throw error;
      return (data as Combo[]) || [];
    },
  });

export const useSaveCombo = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (combo: Partial<Combo> & { restaurant_id: string; combo_items: ComboItem[] }) => {
      let comboId = combo.id;
      const payload: any = {
        restaurant_id: combo.restaurant_id,
        name: combo.name,
        description: combo.description ?? null,
        image: combo.image ?? null,
        special_price: combo.special_price,
        is_active: combo.is_active ?? true,
      };
      if (comboId) {
        const { error } = await (supabase as any).from('combo_deals').update(payload).eq('id', comboId);
        if (error) throw error;
        await (supabase as any).from('combo_deal_items').delete().eq('combo_id', comboId);
      } else {
        const { data, error } = await (supabase as any).from('combo_deals').insert(payload).select('id').single();
        if (error) throw error;
        comboId = data.id;
      }
      if (combo.combo_items.length > 0) {
        const rows = combo.combo_items.map((i) => ({
          combo_id: comboId, menu_item_id: i.menu_item_id, quantity: i.quantity,
        }));
        const { error } = await (supabase as any).from('combo_deal_items').insert(rows);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['combos', restaurantId] }),
  });
};

export const useDeleteCombo = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('combo_deals').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['combos', restaurantId] }),
  });
};
