import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { enqueue } from '@/lib/offlineQueue';

export interface POSSale {
  id: string;
  restaurant_id: string;
  recorded_by_staff_id: string | null;
  subtotal: number;
  discount: number;
  tip_amount: number;
  tip_staff_id: string | null;
  total: number;
  payment_method: string;
  customer_name: string | null;
  customer_phone: string | null;
  note: string | null;
  created_at: string;
}

export interface POSSaleItem {
  menu_item_id: string | null;
  name: string;
  price: number;
  quantity: number;
}

export interface POSSaleInput {
  restaurant_id: string;
  recorded_by_staff_id?: string | null;
  items: POSSaleItem[];
  discount?: number;
  tip_amount?: number;
  tip_staff_id?: string | null;
  payment_method?: string;
  customer_name?: string;
  customer_phone?: string;
  note?: string;
}

export const useRecentPOSSales = (restaurantId?: string, limit = 50) =>
  useQuery({
    queryKey: ['pos-sales', restaurantId, limit],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('pos_sales')
        .select('*, items:pos_sale_items(*)')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as (POSSale & { items: POSSaleItem[] })[];
    },
  });

export const useCreatePOSSale = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: POSSaleInput) => {
      const subtotal = input.items.reduce((s, i) => s + Number(i.price) * i.quantity, 0);
      const discount = input.discount || 0;
      const tip = input.tip_amount || 0;
      const total = Math.max(0, subtotal - discount) + tip;
      const client_uuid = crypto.randomUUID();
      const sale_id = crypto.randomUUID();

      const payload = {
        id: sale_id,
        client_uuid,
        restaurant_id: input.restaurant_id,
        recorded_by_staff_id: input.recorded_by_staff_id ?? null,
        subtotal,
        discount,
        tip_amount: tip,
        tip_staff_id: input.tip_staff_id ?? null,
        total,
        payment_method: input.payment_method || 'cash',
        customer_name: input.customer_name || null,
        customer_phone: input.customer_phone || null,
        note: input.note || null,
      };
      const itemRows = input.items.map((i) => ({
        sale_id,
        menu_item_id: i.menu_item_id ?? null,
        name: i.name,
        price: i.price,
        quantity: i.quantity,
      }));

      try {
        const { error } = await (supabase as any).from('pos_sales').insert(payload);
        if (error) throw error;
        const { error: ie } = await (supabase as any).from('pos_sale_items').insert(itemRows);
        if (ie) throw ie;

        // Backend mirrors POS sale items to an active kitchen/staff order.
        // Keeping this client-side mirror too would create duplicate POS orders.

        return { online: true, sale_id };
      } catch (e: any) {
        const msg = String(e?.message || '');
        if (msg.includes('RESTAURANT_CREDIT_EXHAUSTED')) {
          throw new Error('🚫 ক্রেডিট শেষ — Admin approve না করা পর্যন্ত POS sale করা যাবে না। Credit page থেকে load request পাঠান।');
        }
        // Fallback: queue offline
        await enqueue({
          kind: 'pos_sale',
          payload,
          items: itemRows,
          client_uuid,
          created_at: Date.now(),
        });
        return { online: false, sale_id };
      }
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['pos-sales', restaurantId] });
      qc.invalidateQueries({ queryKey: ['staff-tips', restaurantId] });
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
      toast({
        title: res.online ? '✅ Sale recorded' : '📥 Saved offline',
        description: res.online ? 'Sale synced to server.' : 'Will auto-sync when online.',
      });
    },
    onError: (e: any) => toast({ title: 'POS sale blocked', description: e.message, variant: 'destructive' }),
  });
};
