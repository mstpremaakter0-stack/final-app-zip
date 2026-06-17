import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export interface StaffTipWallet {
  staff_id: string;
  restaurant_id: string;
  total_earned: number;
  total_paid_out: number;
  balance: number;
  updated_at: string;
  staff_name?: string;
  staff_role?: string;
}

export interface TipTransaction {
  id: string;
  restaurant_id: string;
  staff_id: string;
  amount: number;
  type: 'tip' | 'earned' | 'payout';
  source: string | null;
  order_id: string | null;
  pos_sale_id: string | null;
  note: string | null;
  created_at: string;
  customer_name?: string | null;
  customer_phone?: string | null;
}

export const useStaffTipWallets = (restaurantId?: string) =>
  useQuery({
    queryKey: ['staff-tips', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('staff_tips')
        .select('*, staff:staff_members(name, staff_role)')
        .eq('restaurant_id', restaurantId)
        .order('balance', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r: any) => ({
        ...r,
        staff_name: r.staff?.name,
        staff_role: r.staff?.staff_role,
      })) as StaffTipWallet[];
    },
  });

export const useTipTransactions = (restaurantId?: string, staffId?: string, limit = 50) =>
  useQuery({
    queryKey: ['tip-tx', restaurantId, staffId, limit],
    enabled: !!restaurantId,
    queryFn: async () => {
      let q = (supabase as any)
        .from('tip_transactions')
        .select('*, order:orders(customer_name,customer_phone)')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (staffId) q = q.eq('staff_id', staffId);
      const { data, error } = await q;
      if (error) throw error;
      return ((data ?? []) as any[]).map((r) => ({
        ...r,
        customer_name: r.order?.customer_name ?? null,
        customer_phone: r.order?.customer_phone ?? null,
      })) as TipTransaction[];
    },
  });

export const usePayoutTip = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ staff_id, amount, note }: { staff_id: string; amount: number; note?: string }) => {
      const { data, error } = await (supabase as any).rpc('payout_staff_tip', {
        _staff_id: staff_id,
        _amount: amount,
        _note: note ?? null,
      });
      if (error) throw error;
      const r = data as { success: boolean; error?: string; new_balance?: number };
      if (!r.success) throw new Error(r.error || 'Payout failed');
      return r;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['staff-tips', restaurantId] });
      qc.invalidateQueries({ queryKey: ['tip-tx', restaurantId] });
      toast({ title: '💸 Payout recorded' });
    },
    onError: (e: any) => toast({ title: 'Payout failed', description: e.message, variant: 'destructive' }),
  });
};
