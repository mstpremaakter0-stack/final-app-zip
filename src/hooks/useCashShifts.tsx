import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export interface CashShift {
  id: string;
  restaurant_id: string;
  opened_by_staff_id: string | null;
  opened_by_user_id: string | null;
  closed_by_staff_id: string | null;
  closed_by_user_id: string | null;
  opening_cash: number;
  expected_cash: number;
  actual_cash: number | null;
  variance: number | null;
  total_sales: number;
  cash_sales: number;
  bkash_sales: number;
  nagad_sales: number;
  card_sales: number;
  other_sales: number;
  order_count: number;
  status: 'open' | 'closed' | 'reconciled';
  notes: string | null;
  opened_at: string;
  closed_at: string | null;
}

export interface CashMovement {
  id: string;
  shift_id: string;
  restaurant_id: string;
  type: 'paid_out' | 'cash_drop' | 'refund' | 'expense' | 'other';
  amount: number;
  reason: string | null;
  recorded_by_staff_id: string | null;
  created_at: string;
}

const num = (v: any) => Number(v ?? 0);

export const useOpenShift = (restaurantId?: string) =>
  useQuery({
    queryKey: ['cash-shift-open', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_shifts')
        .select('id, restaurant_id, opened_by_staff_id, opened_by_user_id, closed_by_staff_id, closed_by_user_id, opening_cash, expected_cash, actual_cash, variance, total_sales, cash_sales, bkash_sales, nagad_sales, card_sales, other_sales, order_count, status, notes, opened_at, closed_at, created_at, updated_at')
        .eq('restaurant_id', restaurantId!)
        .eq('status', 'open')
        .maybeSingle();
      if (error) throw error;
      return data as CashShift | null;
    },
    refetchInterval: 30_000,
  });

export const useShiftHistory = (restaurantId?: string, limit = 30) =>
  useQuery({
    queryKey: ['cash-shifts', restaurantId, limit],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_shifts')
        .select('id, restaurant_id, opened_by_staff_id, opened_by_user_id, closed_by_staff_id, closed_by_user_id, opening_cash, expected_cash, actual_cash, variance, total_sales, cash_sales, bkash_sales, nagad_sales, card_sales, other_sales, order_count, status, notes, opened_at, closed_at, created_at, updated_at')
        .eq('restaurant_id', restaurantId!)
        .order('opened_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as CashShift[];
    },
  });

export const useShiftMovements = (shiftId?: string) =>
  useQuery({
    queryKey: ['cash-movements', shiftId],
    enabled: !!shiftId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cash_shift_movements')
        .select('id, shift_id, restaurant_id, type, amount, reason, recorded_by_staff_id, recorded_by_user_id, created_at')
        .eq('shift_id', shiftId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as CashMovement[];
    },
  });

// Compute live totals for an open shift from POS sales + QR orders since opened_at
export const useLiveShiftTotals = (shift?: CashShift | null) =>
  useQuery({
    queryKey: ['shift-live-totals', shift?.id],
    enabled: !!shift && shift.status === 'open',
    refetchInterval: 30_000,
    queryFn: async () => {
      const since = shift!.opened_at;
      const [posRes, ordRes, mvRes] = await Promise.all([
        supabase
          .from('pos_sales')
          .select('total, payment_method')
          .eq('restaurant_id', shift!.restaurant_id)
          .gte('created_at', since),
        supabase
          .from('orders')
          .select('total, payment_method, status')
          .eq('restaurant_id', shift!.restaurant_id)
          .gte('created_at', since)
          .neq('status', 'cancelled')
          .neq('source', 'pos'),
        supabase
          .from('cash_shift_movements')
          .select('type, amount')
          .eq('shift_id', shift!.id),
      ]);
      const pos = posRes.data ?? [];
      const ord = ordRes.data ?? [];
      const mv = mvRes.data ?? [];

      const bucket = (m: string) => {
        const k = (m || 'cash').toLowerCase();
        if (k.includes('bkash')) return 'bkash';
        if (k.includes('nagad')) return 'nagad';
        if (k.includes('card')) return 'card';
        if (k.includes('cash')) return 'cash';
        return 'other';
      };

      const totals = { cash: 0, bkash: 0, nagad: 0, card: 0, other: 0, count: 0 };
      pos.forEach((r) => { totals[bucket(r.payment_method) as keyof typeof totals] += num(r.total); totals.count++; });
      ord.forEach((r) => { totals[bucket(r.payment_method) as keyof typeof totals] += num(r.total); totals.count++; });

      const paidOut = mv.filter((m) => m.type === 'paid_out' || m.type === 'expense' || m.type === 'cash_drop')
        .reduce((s, m) => s + num(m.amount), 0);
      const refunds = mv.filter((m) => m.type === 'refund').reduce((s, m) => s + num(m.amount), 0);

      const expectedCash = num(shift!.opening_cash) + totals.cash - paidOut - refunds;
      const grandTotal = totals.cash + totals.bkash + totals.nagad + totals.card + totals.other;

      return { ...totals, paidOut, refunds, expectedCash, grandTotal };
    },
  });

export const useOpenShiftMutation = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ openingCash, notes }: { openingCash: number; notes?: string }) => {
      if (!restaurantId) throw new Error('No restaurant');
      const { data: { user } } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('cash_shifts')
        .insert({
          restaurant_id: restaurantId,
          opening_cash: openingCash,
          expected_cash: openingCash,
          opened_by_user_id: user?.id ?? null,
          notes: notes ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cash-shift-open', restaurantId] });
      qc.invalidateQueries({ queryKey: ['cash-shifts', restaurantId] });
      toast({ title: 'শিফট চালু হয়েছে', description: 'এখন বিক্রি record করতে পারবেন।' });
    },
    onError: (e: any) => toast({ title: 'শিফট খুলতে সমস্যা', description: e.message, variant: 'destructive' }),
  });
};

export const useCloseShiftMutation = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      shift,
      actualCash,
      totals,
      notes,
    }: {
      shift: CashShift;
      actualCash: number;
      totals: { cash: number; bkash: number; nagad: number; card: number; other: number; count: number; expectedCash: number };
      notes?: string;
    }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const grandTotal = totals.cash + totals.bkash + totals.nagad + totals.card + totals.other;
      const variance = actualCash - totals.expectedCash;
      const { data, error } = await supabase
        .from('cash_shifts')
        .update({
          status: 'closed',
          actual_cash: actualCash,
          variance,
          expected_cash: totals.expectedCash,
          cash_sales: totals.cash,
          bkash_sales: totals.bkash,
          nagad_sales: totals.nagad,
          card_sales: totals.card,
          other_sales: totals.other,
          total_sales: grandTotal,
          order_count: totals.count,
          closed_by_user_id: user?.id ?? null,
          notes: notes ?? shift.notes,
        })
        .eq('id', shift.id)
        .select()
        .single();
      if (error) throw error;
      return data as CashShift;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['cash-shift-open', restaurantId] });
      qc.invalidateQueries({ queryKey: ['cash-shifts', restaurantId] });
      const v = num(data.variance);
      if (Math.abs(v) < 1) {
        toast({ title: '✅ শিফট close — নিখুঁত মিল!', description: 'কোনো গরমিল নেই।' });
      } else if (v < -100) {
        toast({ title: '🚨 বড় গরমিল!', description: `${v.toFixed(2)}৳ কম। সংশ্লিষ্ট staff lock হয়েছে।`, variant: 'destructive' });
      } else {
        toast({ title: 'শিফট close হয়েছে', description: `Variance: ${v.toFixed(2)}৳` });
      }
    },
    onError: (e: any) => toast({ title: 'Close করতে সমস্যা', description: e.message, variant: 'destructive' }),
  });
};

export const useAddMovement = (restaurantId?: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ shiftId, type, amount, reason }: { shiftId: string; type: CashMovement['type']; amount: number; reason?: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { data, error } = await supabase
        .from('cash_shift_movements')
        .insert({
          shift_id: shiftId,
          restaurant_id: restaurantId!,
          type,
          amount,
          reason: reason ?? null,
          recorded_by_user_id: user?.id ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: ['cash-movements', vars.shiftId] });
      qc.invalidateQueries({ queryKey: ['shift-live-totals', vars.shiftId] });
      toast({ title: 'Recorded', description: 'Cash movement যোগ করা হয়েছে।' });
    },
    onError: (e: any) => toast({ title: 'যোগ করতে সমস্যা', description: e.message, variant: 'destructive' }),
  });
};

export const useDailyReports = (restaurantId?: string, limit = 30) =>
  useQuery({
    queryKey: ['daily-reports', restaurantId, limit],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('daily_cash_reports')
        .select('id, restaurant_id, report_date, cash_total, bkash_total, nagad_total, card_total, other_total, pos_sales_total, qr_orders_total, grand_total, expected_cash, actual_cash, variance, order_count, pos_count, qr_count, shift_count, notification_sent, notification_channels, generated_at, created_at')
        .eq('restaurant_id', restaurantId!)
        .order('report_date', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data ?? [];
    },
  });
