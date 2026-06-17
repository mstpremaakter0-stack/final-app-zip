import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export interface MenuRecipe {
  id: string;
  menu_item_id: string;
  inventory_item_id: string;
  quantity_used: number;
  inventory_name?: string;
  inventory_unit?: string;
  cost_per_unit?: number;
}

export const useMenuRecipe = (menuItemId?: string) =>
  useQuery({
    queryKey: ['menu-recipe', menuItemId],
    enabled: !!menuItemId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('menu_recipes')
        .select('id, menu_item_id, inventory_item_id, quantity_used, inventory_items(name, unit, cost_per_unit)')
        .eq('menu_item_id', menuItemId);
      if (error) throw error;
      return (data ?? []).map((r: any) => ({
        id: r.id,
        menu_item_id: r.menu_item_id,
        inventory_item_id: r.inventory_item_id,
        quantity_used: Number(r.quantity_used),
        inventory_name: r.inventory_items?.name,
        inventory_unit: r.inventory_items?.unit,
        cost_per_unit: Number(r.inventory_items?.cost_per_unit ?? 0),
      })) as MenuRecipe[];
    },
  });

export const useRecipeCost = (menuItemId?: string) =>
  useQuery({
    queryKey: ['recipe-cost', menuItemId],
    enabled: !!menuItemId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_recipe_cost', { _menu_item_id: menuItemId });
      if (error) throw error;
      return Number(data ?? 0);
    },
  });

export const useRecipeMutations = (menuItemId?: string) => {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['menu-recipe', menuItemId] });
    qc.invalidateQueries({ queryKey: ['recipe-cost', menuItemId] });
  };

  const upsert = useMutation({
    mutationFn: async ({ inventory_item_id, quantity_used }: { inventory_item_id: string; quantity_used: number }) => {
      const { error } = await (supabase as any).from('menu_recipes').upsert({
        menu_item_id: menuItemId,
        inventory_item_id,
        quantity_used,
      }, { onConflict: 'menu_item_id,inventory_item_id' });
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast({ title: '✅ Saved' }); },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  // Phase 7: Batch upsert — saves N ingredients in 1 round-trip instead of N.
  const bulkUpsert = useMutation({
    mutationFn: async (rows: Array<{ inventory_item_id: string; quantity_used: number }>) => {
      if (!menuItemId || rows.length === 0) return;
      const payload = rows.map(r => ({ menu_item_id: menuItemId, ...r }));
      const { error } = await (supabase as any)
        .from('menu_recipes')
        .upsert(payload, { onConflict: 'menu_item_id,inventory_item_id' });
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast({ title: '✅ All ingredients saved' }); },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('menu_recipes').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast({ title: '🗑️ Removed' }); },
  });

  // Phase 7: Batch delete — removes N ingredients in 1 round-trip.
  const bulkRemove = useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) return;
      const { error } = await (supabase as any).from('menu_recipes').delete().in('id', ids);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast({ title: '🗑️ Removed' }); },
  });

  return { upsert, bulkUpsert, remove, bulkRemove };
};
