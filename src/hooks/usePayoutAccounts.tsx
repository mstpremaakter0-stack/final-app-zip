import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type PayoutMethod = 'bkash' | 'nagad' | 'upay' | 'bank';

export interface PlatformPayoutAccount {
  id: string;
  method: PayoutMethod;
  account_name: string;
  account_number: string;
  branch: string | null;
  instructions: string | null;
  is_active: boolean;
  sort_order: number;
}

/* ===== Platform (master) accounts ===== */
export function usePlatformPayoutAccounts(opts?: { activeOnly?: boolean }) {
  return useQuery({
    queryKey: ['platform-payout-accounts', opts?.activeOnly ?? true],
    queryFn: async () => {
      let q = supabase
        .from('platform_payout_accounts')
        .select('id, method, account_name, account_number, branch, instructions, is_active, sort_order, created_at, updated_at')
        .order('sort_order', { ascending: true })
        .order('method', { ascending: true });
      if (opts?.activeOnly !== false) q = q.eq('is_active', true);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as PlatformPayoutAccount[];
    },
    staleTime: 60_000,
  });
}

export function useUpsertPlatformPayoutAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<PlatformPayoutAccount> & { method: PayoutMethod; account_name: string; account_number: string }) => {
      const { error } = input.id
        ? await supabase.from('platform_payout_accounts').update(input).eq('id', input.id)
        : await supabase.from('platform_payout_accounts').insert(input as any);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform-payout-accounts'] }),
  });
}

export function useDeletePlatformPayoutAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('platform_payout_accounts').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['platform-payout-accounts'] }),
  });
}

/* ===== Rider payout accounts ===== */
export interface RiderPayoutAccount {
  id: string;
  rider_id: string;
  method: PayoutMethod;
  account_name: string;
  account_number: string;
  branch: string | null;
  is_default: boolean;
}

export function useRiderPayoutAccounts(riderId: string | undefined) {
  return useQuery({
    queryKey: ['rider-payout-accounts', riderId],
    enabled: !!riderId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('rider_payout_accounts')
        .select('id, rider_id, method, account_name, account_number, branch, is_default, created_at, updated_at')
        .eq('rider_id', riderId!)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as RiderPayoutAccount[];
    },
  });
}

export function useUpsertRiderPayoutAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<RiderPayoutAccount> & { rider_id: string; method: PayoutMethod; account_name: string; account_number: string }) => {
      if (input.is_default) {
        await supabase.from('rider_payout_accounts').update({ is_default: false }).eq('rider_id', input.rider_id);
      }
      const { error } = input.id
        ? await supabase.from('rider_payout_accounts').update(input).eq('id', input.id)
        : await supabase.from('rider_payout_accounts').insert(input as any);
      if (error) throw error;
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['rider-payout-accounts', v.rider_id] }),
  });
}

export function useDeleteRiderPayoutAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; rider_id: string }) => {
      const { error } = await supabase.from('rider_payout_accounts').delete().eq('id', input.id);
      if (error) throw error;
    },
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ['rider-payout-accounts', v.rider_id] }),
  });
}

/* ===== Proof upload ===== */
export async function uploadPaymentProof(file: File): Promise<string> {
  const { data: u } = await supabase.auth.getUser();
  const uid = u.user?.id;
  if (!uid) throw new Error('Login required');
  const ext = file.name.split('.').pop() || 'jpg';
  const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('payment-proofs').upload(path, file, {
    upsert: false,
    contentType: file.type || 'image/jpeg',
  });
  if (error) throw error;
  const { data } = await supabase.storage.from('payment-proofs').createSignedUrl(path, 60 * 60 * 24 * 365);
  // Store path; signed URL is short-lived. Reader will sign on demand.
  return path;
}

export async function signProofUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const { data } = await supabase.storage.from('payment-proofs').createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

export const methodLabel = (m: PayoutMethod) =>
  ({ bkash: 'bKash', nagad: 'Nagad', upay: 'Upay', bank: 'Bank' }[m]);
