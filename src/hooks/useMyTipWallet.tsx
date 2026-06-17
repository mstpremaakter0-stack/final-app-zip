import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface MyTipWallet {
  total_earned: number;
  total_paid_out: number;
  balance: number;
}

export interface MyTipTx {
  id: string;
  amount: number;
  type: 'tip' | 'earned' | 'payout';
  source: string | null;
  note: string | null;
  created_at: string;
  order_id: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
}

/** Staff-side: own tip wallet + last N transactions (with customer info). */
export const useMyTipWallet = (staffId?: string, restaurantId?: string, limit = 5) => {
  return useQuery({
    queryKey: ['my-tip-wallet', staffId, restaurantId, limit],
    enabled: !!staffId && !!restaurantId,
    staleTime: 20_000,
    queryFn: async () => {
      const [{ data: wallet }, { data: txs }] = await Promise.all([
        (supabase as any)
          .from('staff_tips')
          .select('total_earned,total_paid_out,balance')
          .eq('staff_id', staffId)
          .eq('restaurant_id', restaurantId)
          .maybeSingle(),
        (supabase as any)
          .from('tip_transactions')
          .select('id,amount,type,source,note,created_at,order_id,order:orders(customer_name,customer_phone)')
          .eq('staff_id', staffId)
          .eq('restaurant_id', restaurantId)
          .order('created_at', { ascending: false })
          .limit(limit),
      ]);
      const transactions: MyTipTx[] = (txs ?? []).map((r: any) => ({
        id: r.id,
        amount: r.amount,
        type: r.type,
        source: r.source,
        note: r.note,
        created_at: r.created_at,
        order_id: r.order_id,
        customer_name: r.order?.customer_name ?? null,
        customer_phone: r.order?.customer_phone ?? null,
      }));
      return {
        wallet: (wallet as MyTipWallet | null) ?? { total_earned: 0, total_paid_out: 0, balance: 0 },
        transactions,
      };
    },
  });
};
