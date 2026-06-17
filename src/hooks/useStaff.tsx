import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

export type StaffRole = 'waiter' | 'chef' | 'manager' | 'cashier' | 'cleaner' | 'other';

export interface StaffMember {
  id: string;
  restaurant_id: string;
  user_id: string | null;
  name: string;
  phone: string | null;
  pin_code: string | null;
  staff_role: StaffRole;
  hourly_rate: number;
  is_active: boolean;
  created_at: string;
}

export interface AttendanceRow {
  id: string;
  staff_id: string;
  restaurant_id: string;
  check_in_at: string;
  check_out_at: string | null;
  total_minutes: number | null;
  notes: string | null;
}

export interface StaffPerformance {
  staff_id: string;
  name: string;
  staff_role: StaffRole;
  total_orders: number;
  served_orders: number;
  avg_serve_minutes: number | null;
  total_hours: number;
  total_revenue: number;
  attendance_count: number;
}

export const useStaffList = (restaurantId?: string) =>
  useQuery({
    queryKey: ['staff-list', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('staff_members')
        .select('id, restaurant_id, user_id, name, phone, pin_code, staff_role, hourly_rate, is_active, created_at')
        .eq('restaurant_id', restaurantId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as StaffMember[];
    },
  });

export const useStaffMutations = (restaurantId?: string) => {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: ['staff-list', restaurantId] });

  const create = useMutation({
    mutationFn: async (s: Partial<StaffMember>) => {
      const { data, error } = await (supabase as any).from('staff_members').insert({
        restaurant_id: restaurantId,
        name: s.name,
        phone: s.phone || null,
        pin_code: s.pin_code || null,
        staff_role: s.staff_role || 'waiter',
        hourly_rate: s.hourly_rate ?? 0,
        is_active: s.is_active ?? true,
      }).select('id').single();
      if (error) throw error;
      return data as { id: string };
    },
    onSuccess: () => {
      invalidate();
      toast({ title: '✅ Staff added' });
    },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  const update = useMutation({
    mutationFn: async ({ id, ...patch }: Partial<StaffMember> & { id: string }) => {
      const { error } = await (supabase as any).from('staff_members').update(patch).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: '✅ Updated' });
    },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from('staff_members').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: '🗑️ Removed' });
    },
  });

  return { create, update, remove };
};

export const useAttendance = (restaurantId?: string, days = 7) =>
  useQuery({
    queryKey: ['attendance', restaurantId, days],
    enabled: !!restaurantId,
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86400000).toISOString();
      const { data, error } = await (supabase as any)
        .from('staff_attendance')
        .select('id, staff_id, restaurant_id, check_in_at, check_out_at, total_minutes, notes')
        .eq('restaurant_id', restaurantId)
        .gte('check_in_at', since)
        .order('check_in_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as AttendanceRow[];
    },
  });

export const useStaffPerformance = (restaurantId?: string, days = 30) =>
  useQuery({
    queryKey: ['staff-perf', restaurantId, days],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_staff_performance', {
        _restaurant_id: restaurantId,
        _days: days,
      });
      if (error) throw error;
      return (data ?? []) as StaffPerformance[];
    },
  });

const usePinCheckInOut = () =>
  useMutation({
    mutationFn: async ({ restaurantId, pin }: { restaurantId: string; pin: string }) => {
      const { data, error } = await (supabase as any).rpc('pin_check_in_out', {
        _restaurant_id: restaurantId,
        _pin: pin,
      });
      if (error) throw error;
      return data as { success: boolean; error?: string; action?: string; staff_name?: string; total_minutes?: number };
    },
  });

const useAssignOrder = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ orderId, staffId }: { orderId: string; staffId: string | null }) => {
      const { data, error } = await (supabase as any).rpc('assign_order_to_staff', {
        _order_id: orderId,
        _staff_id: staffId,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['staff-perf'] });
      toast({ title: '✅ Assigned' });
    },
    onError: (e: any) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });
};
