import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export interface WaCreditRequest {
  id: string;
  restaurant_id: string;
  credits_amount: number;
  bdt_amount: number;
  bkash_number: string | null;
  bkash_trx_id: string | null;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  reviewed_at: string | null;
  created_at: string;
  restaurants?: { name: string; slug: string } | null;
}

/** Owner: list their own requests */
export const useMyWaCreditRequests = (restaurantId?: string) =>
  useQuery({
    queryKey: ['wa-credit-requests', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('whatsapp_credit_requests')
        .select('id,restaurant_id,credits_amount,bdt_amount,bkash_number,bkash_trx_id,status,admin_note,reviewed_at,created_at')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as WaCreditRequest[];
    },
  });

/** Owner: create a new request */
export const useCreateWaCreditRequest = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { credits: number; bdt: number; bkash_number: string; bkash_trx_id: string }) => {
      if (!restaurantId) throw new Error('No restaurant');
      const { data, error } = await (supabase as any).rpc('request_wa_credits', {
        _restaurant_id: restaurantId,
        _credits: input.credits,
        _bdt: input.bdt,
        _bkash_number: input.bkash_number,
        _bkash_trx_id: input.bkash_trx_id,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['wa-credit-requests', restaurantId] });
      toast({ title: '✅ Request পাঠানো হয়েছে', description: 'Admin verify করে credit add করবে।' });
    },
    onError: (e: any) => toast({ title: 'Request fail', description: e.message, variant: 'destructive' }),
  });
};

/** Admin: list all pending */
export const useAllPendingWaCreditRequests = () =>
  useQuery({
    queryKey: ['admin-wa-credit-requests'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('whatsapp_credit_requests')
        .select('id,restaurant_id,credits_amount,bdt_amount,bkash_number,bkash_trx_id,status,admin_note,reviewed_at,created_at,restaurants(name,slug)')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as WaCreditRequest[];
    },
  });

/** Admin: approve / reject */
export const useDecideWaCreditRequest = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, approve, note }: { id: string; approve: boolean; note?: string }) => {
      const { data, error } = await (supabase as any).rpc('approve_wa_credit_request', {
        _request_id: id,
        _approve: approve,
        _note: note ?? null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['admin-wa-credit-requests'] });
      toast({ title: vars.approve ? '✅ Approved & credits added' : '❌ Rejected' });
    },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });
};
