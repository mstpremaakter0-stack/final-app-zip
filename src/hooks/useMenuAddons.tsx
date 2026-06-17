import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface AddonOption {
  id: string;
  group_id: string;
  name: string;
  extra_price: number;
  is_active: boolean;
  sort_order: number;
}

export interface AddonGroup {
  id: string;
  menu_item_id: string;
  name: string;
  multi_select: boolean;
  sort_order: number;
  options: AddonOption[];
}

export const useMenuAddons = (menuItemId: string | null | undefined) => {
  return useQuery({
    queryKey: ['menu_addons', menuItemId],
    enabled: !!menuItemId,
    queryFn: async (): Promise<AddonGroup[]> => {
      const { data: groups, error: ge } = await supabase
        .from('menu_item_addon_groups')
        .select('id, menu_item_id, name, multi_select, sort_order')
        .eq('menu_item_id', menuItemId!)
        .order('sort_order', { ascending: true });
      if (ge) throw ge;
      if (!groups?.length) return [];
      const ids = groups.map((g) => g.id);
      const { data: opts, error: oe } = await supabase
        .from('menu_item_addon_options')
        .select('id, group_id, name, extra_price, is_active, sort_order')
        .in('group_id', ids)
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
      if (oe) throw oe;
      return groups.map((g) => ({
        ...g,
        options: ((opts ?? []) as AddonOption[])
          .filter((o) => o.group_id === g.id)
          .map((o) => ({ ...o, extra_price: Number(o.extra_price) })),
      }));
    },
    staleTime: 60_000,
  });
};

// Owner-side: list ALL groups+options (including inactive options) for management
export const useMenuAddonsOwner = (menuItemId: string | null | undefined) => {
  return useQuery({
    queryKey: ['menu_addons_owner', menuItemId],
    enabled: !!menuItemId,
    queryFn: async (): Promise<AddonGroup[]> => {
      const { data: groups, error: ge } = await supabase
        .from('menu_item_addon_groups')
        .select('id, menu_item_id, name, multi_select, sort_order')
        .eq('menu_item_id', menuItemId!)
        .order('sort_order', { ascending: true });
      if (ge) throw ge;
      if (!groups?.length) return [];
      const ids = groups.map((g) => g.id);
      const { data: opts, error: oe } = await supabase
        .from('menu_item_addon_options')
        .select('id, group_id, name, extra_price, is_active, sort_order')
        .in('group_id', ids)
        .order('sort_order', { ascending: true });
      if (oe) throw oe;
      return groups.map((g) => ({
        ...g,
        options: ((opts ?? []) as AddonOption[])
          .filter((o) => o.group_id === g.id)
          .map((o) => ({ ...o, extra_price: Number(o.extra_price) })),
      }));
    },
  });
};

export const useAddonMutations = (menuItemId: string) => {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['menu_addons', menuItemId] });
    qc.invalidateQueries({ queryKey: ['menu_addons_owner', menuItemId] });
  };

  return {
    createGroup: useMutation({
      mutationFn: async (input: { name: string; multi_select: boolean }) => {
        const { error } = await supabase
          .from('menu_item_addon_groups')
          .insert({ menu_item_id: menuItemId, name: input.name, multi_select: input.multi_select });
        if (error) throw error;
      },
      onSuccess: invalidate,
    }),
    deleteGroup: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase.from('menu_item_addon_groups').delete().eq('id', id);
        if (error) throw error;
      },
      onSuccess: invalidate,
    }),
    createOption: useMutation({
      mutationFn: async (input: { group_id: string; name: string; extra_price: number }) => {
        const { error } = await supabase
          .from('menu_item_addon_options')
          .insert({ group_id: input.group_id, name: input.name, extra_price: input.extra_price });
        if (error) throw error;
      },
      onSuccess: invalidate,
    }),
    deleteOption: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase.from('menu_item_addon_options').delete().eq('id', id);
        if (error) throw error;
      },
      onSuccess: invalidate,
    }),
  };
};
