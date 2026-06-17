import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { PayoutMethod } from '@/hooks/usePayoutAccounts';

export interface OwnerPayoutAccount {
  id: string;
  owner_id: string;
  method: PayoutMethod;
  account_name: string;
  account_number: string;
  branch: string | null;
  is_default: boolean;
}

export function useOwnerPayoutAccounts() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['owner-payout-accounts', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('owner_payout_accounts')
        .select('id, owner_id, method, account_name, account_number, branch, is_default, created_at, updated_at')
        .eq('owner_id', user!.id)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as OwnerPayoutAccount[];
    },
  });
}

export function useUpsertOwnerPayoutAccount() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: Partial<OwnerPayoutAccount> & { method: PayoutMethod; account_name: string; account_number: string }) => {
      if (!user) throw new Error('Login required');
      const payload = { ...input, owner_id: user.id };
      if (payload.is_default) {
        await supabase.from('owner_payout_accounts').update({ is_default: false }).eq('owner_id', user.id);
      }
      const { error } = input.id
        ? await supabase.from('owner_payout_accounts').update(payload).eq('id', input.id)
        : await supabase.from('owner_payout_accounts').insert(payload as any);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['owner-payout-accounts'] }),
  });
}

export function useDeleteOwnerPayoutAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('owner_payout_accounts').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['owner-payout-accounts'] }),
  });
}

export function useOwnerCodBalance() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['owner-cod-balance', user?.id],
    enabled: !!user,
    refetchInterval: 30_000,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_owner_cod_balance', { _owner_id: user!.id });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return {
        total_cod_collected: Number(row?.total_cod_collected ?? 0),
        pending_settlement: Number(row?.pending_settlement ?? 0),
        paid_settlement: Number(row?.paid_settlement ?? 0),
        available: Number(row?.available ?? 0),
      };
    },
  });
}

export function useOwnerSettlementRequests() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['owner-settlement-requests', user?.id],
    enabled: !!user,
    refetchInterval: 30_000,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('owner_settlement_requests')
        .select('id, owner_id, restaurant_id, amount, method, payout_account_id, account_info, proof_image_url, accepted_terms, status, owner_note, admin_note, requested_at, resolved_at, created_at, updated_at')
        .eq('owner_id', user!.id)
        .order('requested_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateOwnerSettlement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      amount: number;
      payout_account_id: string;
      method: PayoutMethod;
      account_info: string;
      restaurant_id?: string | null;
      proof_image_url?: string | null;
      owner_note?: string | null;
    }) => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error('Login required');
      const { error } = await supabase.from('owner_settlement_requests').insert({
        owner_id: u.user.id,
        amount: input.amount,
        method: input.method,
        payout_account_id: input.payout_account_id,
        account_info: input.account_info,
        restaurant_id: input.restaurant_id ?? null,
        proof_image_url: input.proof_image_url ?? null,
        owner_note: input.owner_note ?? null,
        accepted_terms: true,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['owner-settlement-requests'] });
      qc.invalidateQueries({ queryKey: ['owner-cod-balance'] });
    },
  });
}
