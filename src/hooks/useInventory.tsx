import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export type InventoryUnit = 'kg' | 'g' | 'l' | 'ml' | 'pcs' | 'pack' | 'box';
export type InventoryTxType = 'purchase' | 'sale' | 'wastage' | 'adjustment' | 'initial';

export interface InventoryItem {
  id: string;
  restaurant_id: string;
  name: string;
  name_bn: string | null;
  unit: InventoryUnit;
  current_stock: number;
  low_stock_alert: number;
  cost_per_unit: number;
  supplier: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface InventoryTransaction {
  id: string;
  inventory_item_id: string;
  restaurant_id: string;
  type: InventoryTxType;
  quantity: number;
  unit_cost: number | null;
  total_cost: number | null;
  order_id: string | null;
  menu_item_id: string | null;
  note: string | null;
  created_at: string;
}

export const useInventoryList = (restaurantId?: string) =>
  useQuery({
    queryKey: ['inventory-list', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('inventory_items')
        .select('id, restaurant_id, name, name_bn, unit, current_stock, low_stock_alert, cost_per_unit, supplier, notes, is_active, created_at, updated_at')
        .eq('restaurant_id', restaurantId)
        .eq('is_active', true)
        .order('name');
      if (error) throw error;
      return (data ?? []) as InventoryItem[];
    },
  });

export const useInventoryTransactions = (restaurantId?: string, days = 30) =>
  useQuery({
    queryKey: ['inventory-tx', restaurantId, days],
    enabled: !!restaurantId,
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86400000).toISOString();
      const { data, error } = await (supabase as any)
        .from('inventory_transactions')
        .select('id,restaurant_id,inventory_item_id,menu_item_id,order_id,type,quantity,unit_cost,total_cost,note,created_at,created_by')
        .eq('restaurant_id', restaurantId)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as InventoryTransaction[];
    },
  });

export const useInventoryReport = (restaurantId?: string, days = 30) =>
  useQuery({
    queryKey: ['inventory-report', restaurantId, days],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_inventory_report', {
        _restaurant_id: restaurantId,
        _days: days,
      });
      if (error) throw error;
      return data as {
        total_stock_value: number;
        purchases_value: number;
        wastage_value: number;
        sales_cogs: number;
        low_stock_count: number;
      };
    },
  });

export const useInventoryMutations = (restaurantId?: string) => {
  const qc = useQueryClient();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['inventory-list', restaurantId] });
    qc.invalidateQueries({ queryKey: ['inventory-tx', restaurantId] });
    qc.invalidateQueries({ queryKey: ['inventory-report', restaurantId] });
  };

  const create = useMutation({
    mutationFn: async (item: Partial<InventoryItem>) => {
      const { error } = await (supabase as any).from('inventory_items').insert({
        restaurant_id: restaurantId,
        name: item.name,
        name_bn: item.name_bn || null,
        unit: item.unit || 'pcs',
        current_stock: item.current_stock ?? 0,
        low_stock_alert: item.low_stock_alert ?? 0,
        cost_per_unit: item.cost_per_unit ?? 0,
        supplier: item.supplier || null,
        notes: item.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast({ title: '✅ Item added' }); },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  const update = useMutation({
    mutationFn: async ({ id, ...patch }: Partial<InventoryItem> & { id: string }) => {
      const { error } = await (supabase as any).from('inventory_items').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast({ title: '✅ Updated' }); },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('inventory_items').update({ is_active: false }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast({ title: '🗑️ Removed' }); },
  });

  const purchase = useMutation({
    mutationFn: async ({ id, quantity, unit_cost, note }: { id: string; quantity: number; unit_cost: number; note?: string }) => {
      const { data, error } = await (supabase as any).rpc('record_inventory_purchase', {
        _inventory_item_id: id, _quantity: quantity, _unit_cost: unit_cost, _note: note ?? null,
      });
      if (error) throw error;
      if (!(data as any)?.success) throw new Error((data as any)?.error || 'failed');
    },
    onSuccess: () => { invalidate(); toast({ title: '📦 Purchase recorded' }); },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  const wastage = useMutation({
    mutationFn: async ({ id, quantity, note }: { id: string; quantity: number; note?: string }) => {
      const { data, error } = await (supabase as any).rpc('record_inventory_wastage', {
        _inventory_item_id: id, _quantity: quantity, _note: note ?? null,
      });
      if (error) throw error;
      if (!(data as any)?.success) throw new Error((data as any)?.error || 'failed');
    },
    onSuccess: () => { invalidate(); toast({ title: '🗑️ Wastage logged' }); },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  const adjust = useMutation({
    mutationFn: async ({ id, new_stock, note }: { id: string; new_stock: number; note?: string }) => {
      const { data, error } = await (supabase as any).rpc('adjust_inventory_stock', {
        _inventory_item_id: id, _new_stock: new_stock, _note: note ?? null,
      });
      if (error) throw error;
      if (!(data as any)?.success) throw new Error((data as any)?.error || 'failed');
    },
    onSuccess: () => { invalidate(); toast({ title: '✅ Stock adjusted' }); },
  });

  return { create, update, remove, purchase, wastage, adjust };
};
