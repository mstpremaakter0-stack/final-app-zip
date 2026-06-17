import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCustomerAccount } from '@/hooks/useCustomerAccount';

/**
 * Pulls the logged-in customer's wallet + loyalty history.
 * Auto-resolves the customer phone from past orders / legacy accounts via
 * the `resolve_my_customer_phone` RPC, so wallet/loyalty works from
 * email login alone — no manual phone entry needed.
 */
export function useMyWalletLoyalty() {
  const { user } = useAuth();
  const { data: profile, refetch: refetchProfile } = useCustomerAccount();
  const profilePhone = (profile?.phone || '').trim();

  return useQuery({
    queryKey: ['my-wallet-loyalty', user?.id, profilePhone],
    enabled: !!user?.id,
    queryFn: async () => {
      let phone = profilePhone;
      if (!phone) {
        const { data: resolved } = await (supabase as any).rpc('resolve_my_customer_phone');
        if (resolved) {
          phone = String(resolved).trim();
          // refresh local profile cache so UI picks up the new phone
          refetchProfile?.();
        }
      }
      if (!phone) {
        return { wallet: null, transactions: [] as any[], phone: '' };
      }
      const [walletRes, txRes] = await Promise.all([
        (supabase as any)
          .from('customer_wallets')
          .select('phone, points_balance, total_earned, total_redeemed, updated_at')
          .eq('phone', phone)
          .maybeSingle(),
        (supabase as any)
          .from('loyalty_transactions')
          .select('id, type, points, balance_after, note, created_at, restaurant_id')
          .eq('phone', phone)
          .order('created_at', { ascending: false })
          .limit(30),
      ]);
      return {
        wallet: walletRes.data || null,
        transactions: (txRes.data || []) as any[],
        phone,
      };
    },
  });
}
