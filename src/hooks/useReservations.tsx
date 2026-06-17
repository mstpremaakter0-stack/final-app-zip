import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export type ReservationStatus = 'pending' | 'confirmed' | 'seated' | 'no_show' | 'cancelled';

export interface Reservation {
  id: string;
  restaurant_id: string;
  table_id: string | null;
  customer_name: string;
  customer_phone: string;
  party_size: number;
  scheduled_at: string;
  duration_minutes: number;
  status: ReservationStatus;
  notes: string | null;
  advance_amount: number;
  advance_paid: boolean;
  payment_method: string | null;
  payment_trx_id: string | null;
  payment_sender_number: string | null;
  created_at: string;
}

export const useReservations = (restaurantId: string | undefined, statusFilter?: ReservationStatus[]) => {
  return useQuery({
    queryKey: ['reservations', restaurantId, statusFilter],
    enabled: !!restaurantId,
    queryFn: async () => {
      let q = supabase
        .from('reservations')
        .select('id,restaurant_id,table_id,customer_name,customer_phone,party_size,scheduled_at,duration_minutes,status,notes,advance_amount,advance_paid,payment_method,payment_trx_id,payment_sender_number,created_at')
        .eq('restaurant_id', restaurantId!)
        .order('scheduled_at', { ascending: true });
      if (statusFilter && statusFilter.length > 0) q = q.in('status', statusFilter);
      const { data, error } = await q;
      if (error) throw error;
      return (data || []) as Reservation[];
    },
  });
};

export const useUpdateReservationStatus = (restaurantId: string | undefined) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, table_id }: { id: string; status: ReservationStatus; table_id?: string | null }) => {
      const now = new Date().toISOString();
      const updates: {
        status: ReservationStatus;
        confirmed_at?: string;
        seated_at?: string;
        cancelled_at?: string;
        table_id?: string | null;
      } = { status };
      if (status === 'confirmed') updates.confirmed_at = now;
      if (status === 'seated') updates.seated_at = now;
      if (status === 'cancelled') updates.cancelled_at = now;
      if (table_id !== undefined) updates.table_id = table_id;
      const { error } = await supabase.from('reservations').update(updates).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reservations', restaurantId] });
      toast({ title: '✅ আপডেট হয়েছে' });
    },
    onError: (e: any) => toast({ title: 'আপডেট ব্যর্থ', description: e.message, variant: 'destructive' }),
  });
};

export const useCreateReservation = () => {
  return useMutation({
    mutationFn: async (input: {
      restaurant_id: string;
      customer_name: string;
      customer_phone: string;
      party_size: number;
      scheduled_at: string;
      notes?: string;
      advance_amount?: number;
      advance_paid?: boolean;
      payment_method?: string;
      payment_trx_id?: string;
      payment_sender_number?: string;
      device_id?: string;
    }) => {
      const id = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
      const { error } = await supabase.from('reservations').insert({ id, ...input });
      if (error) throw error;
      return { id, ...input } as unknown as Reservation;
    },
  });
};
