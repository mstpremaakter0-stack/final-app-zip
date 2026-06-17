import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface AdminNavBadges {
  /** Support Inbox unread messages */
  supportUnread: number;
  /** Pending restaurant + rider + partner applications combined */
  pendingApps: number;
  /** Pending payment verifications */
  pendingPayments: number;
  /** Pending owner settlement requests */
  pendingSettlements: number;
}

/**
 * Fetches live pending counts for admin sidebar badges.
 * Subscribes to realtime changes so badges update without page refresh.
 */
export const useAdminNavBadges = (): AdminNavBadges => {
  const qc = useQueryClient();

  const { data: supportUnread = 0 } = useQuery({
    queryKey: ['support-admin-unread-total'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('support_conversations')
        .select('admin_unread_count')
        .gt('admin_unread_count', 0)
        .limit(500);
      if (error) return 0;
      return (data ?? []).reduce((s, r: any) => s + (r.admin_unread_count || 0), 0);
    },
    staleTime: 10_000,
  });

  const { data: pendingApps = 0 } = useQuery({
    queryKey: ['admin-pending-apps-count'],
    queryFn: async () => {
      const [ra, ri, pa] = await Promise.all([
        supabase.from('restaurant_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('rider_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('partner_applications').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      ]);
      return (ra.count ?? 0) + (ri.count ?? 0) + (pa.count ?? 0);
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const { data: pendingPayments = 0 } = useQuery({
    queryKey: ['admin-pending-payments-count'],
    queryFn: async () => {
      const { count } = await supabase
        .from('payment_verifications')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending');
      return count ?? 0;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  const { data: pendingSettlements = 0 } = useQuery({
    queryKey: ['admin-pending-settlements-count'],
    queryFn: async () => {
      const { count } = await supabase
        .from('owner_settlement_requests')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'pending');
      return count ?? 0;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  // Realtime subscription — invalidate counts when tables change
  useEffect(() => {
    const channel = supabase
      .channel('admin-nav-badges')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_applications' },
        () => qc.invalidateQueries({ queryKey: ['admin-pending-apps-count'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rider_applications' },
        () => qc.invalidateQueries({ queryKey: ['admin-pending-apps-count'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partner_applications' },
        () => qc.invalidateQueries({ queryKey: ['admin-pending-apps-count'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payment_verifications' },
        () => qc.invalidateQueries({ queryKey: ['admin-pending-payments-count'] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'owner_settlement_requests' },
        () => qc.invalidateQueries({ queryKey: ['admin-pending-settlements-count'] }))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [qc]);

  return { supportUnread, pendingApps, pendingPayments, pendingSettlements };
};
