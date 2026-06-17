import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/* ============ Payment Verifications ============ */
export function usePaymentVerifications(status: 'pending' | 'approved' | 'rejected' | 'all' = 'pending') {
  return useQuery({
    queryKey: ['admin-pay-verifs', status],
    queryFn: async () => {
      let q = supabase
        .from('payment_verifications')
        .select('*, online_orders(order_code,total,customer_name,customer_phone), entry_users(name,phone,trust_score)')
        .order('created_at', { ascending: false })
        .limit(200);
      if (status !== 'all') q = q.eq('status', status);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 30_000,
  });
}

export function useResolvePaymentVerification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; status: 'approved' | 'rejected'; reject_reason?: string; mark_order_paid?: boolean; order_id?: string }) => {
      const { error } = await supabase.from('payment_verifications').update({
        status: input.status,
        reject_reason: input.reject_reason || null,
        verified_at: new Date().toISOString(),
      }).eq('id', input.id);
      if (error) throw error;
      if (input.status === 'approved' && input.mark_order_paid && input.order_id) {
        await supabase.from('online_orders').update({ payment_received: true }).eq('id', input.order_id);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-pay-verifs'] });
      qc.invalidateQueries({ queryKey: ['admin-trust-monitor'] });
    },
  });
}

/* ============ Trust Monitor ============ */
export function useTrustMonitor() {
  return useQuery({
    queryKey: ['admin-trust-monitor'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('entry_users')
        .select('id,name,phone,trust_score,is_suspended,suspension_reason,suspended_at,wallet_balance,verification_status')
        .order('trust_score', { ascending: true })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 60_000,
  });
}

export function useToggleSuspension() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; suspend: boolean; reason?: string }) => {
      const { error } = await supabase.from('entry_users').update({
        is_suspended: input.suspend,
        suspension_reason: input.suspend ? (input.reason || 'Manual suspension by admin') : null,
        suspended_at: input.suspend ? new Date().toISOString() : null,
      }).eq('id', input.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-trust-monitor'] }),
  });
}

/* ============ Complaints ============ */
export function useComplaints(entryUserId?: string) {
  return useQuery({
    queryKey: ['admin-complaints', entryUserId ?? 'all'],
    queryFn: async () => {
      let q = supabase
        .from('customer_complaints')
        .select('*, entry_users(name,phone)')
        .order('created_at', { ascending: false })
        .limit(200);
      if (entryUserId) q = q.eq('entry_user_id', entryUserId);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useAddComplaint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { entry_user_id: string; severity: 'low' | 'medium' | 'high'; reason: string; order_id?: string | null }) => {
      const { error } = await supabase.from('customer_complaints').insert({
        entry_user_id: input.entry_user_id,
        severity: input.severity,
        reason: input.reason,
        order_id: input.order_id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-complaints'] });
      qc.invalidateQueries({ queryKey: ['admin-trust-monitor'] });
    },
  });
}

export function useResolveComplaint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('customer_complaints').update({ resolved: true }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-complaints'] });
      qc.invalidateQueries({ queryKey: ['admin-trust-monitor'] });
    },
  });
}

/* ============ Live City — riders + active orders ============ */
export function useLiveCityFleet() {
  return useQuery({
    queryKey: ['admin-live-city-fleet'],
    queryFn: async () => {
      const [riders, orders] = await Promise.all([
        supabase.from('riders').select('id,name,phone,current_lat,current_lng,location_updated_at,is_online,is_active')
          .eq('is_online', true).eq('is_active', true).limit(200),
        supabase.from('online_orders')
          .select('id,order_code,status,customer_name,customer_lat,customer_lng,rider_id,rider_lat,rider_lng,total,created_at')
          .in('status', ['pending', 'preparing', 'ready', 'picked_up', 'on_the_way'])
          .order('created_at', { ascending: false })
          .limit(200),
      ]);
      return { riders: riders.data ?? [], orders: orders.data ?? [] };
    },
    refetchInterval: 30_000,
  });
}

/* ============ Reports ============ */
export interface ReportFilter { from: string; to: string }

const ORDER_REPORT_COLUMNS = 'order_code,status,customer_name,customer_phone,total,delivery_fee,payment_method,payment_received,source,created_at,delivered_at,rider_id';
const ORDER_REPORT_PREVIEW_LIMIT = 1000;
const ORDER_REPORT_BATCH_SIZE = 1000;

export function useOrderReport(filter: ReportFilter) {
  return useQuery({
    queryKey: ['admin-report-orders', filter],
    queryFn: async () => {
      // Preview only — first 1000 rows for on-screen display.
      // Full export uses streamOrderReportCsv() below to avoid memory crash.
      const { data, error } = await supabase
        .from('online_orders')
        .select(ORDER_REPORT_COLUMNS)
        .gte('created_at', filter.from)
        .lte('created_at', filter.to)
        .order('created_at', { ascending: false })
        .limit(ORDER_REPORT_PREVIEW_LIMIT);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/**
 * Streams the full order report in {@link ORDER_REPORT_BATCH_SIZE}-row batches
 * and triggers a CSV download. Safe for arbitrarily large datasets — only one
 * batch is held in memory at a time during fetch (full CSV string is built
 * incrementally, then released after browser download).
 *
 * @param onProgress called with (rowsFetched) after each batch
 * @returns total rows exported
 */
export async function streamOrderReportCsv(
  filter: ReportFilter,
  filename: string,
  onProgress?: (rowsFetched: number) => void,
): Promise<number> {
  const headers = ORDER_REPORT_COLUMNS.split(',');
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return '';
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const chunks: string[] = [headers.join(',')];
  let from = 0;
  let total = 0;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const to = from + ORDER_REPORT_BATCH_SIZE - 1;
    const { data, error } = await supabase
      .from('online_orders')
      .select(ORDER_REPORT_COLUMNS)
      .gte('created_at', filter.from)
      .lte('created_at', filter.to)
      .order('created_at', { ascending: false })
      .range(from, to);
    if (error) throw error;
    const rows = data ?? [];
    if (rows.length === 0) break;
    for (const r of rows) {
      chunks.push(headers.map((h) => esc((r as any)[h])).join(','));
    }
    total += rows.length;
    onProgress?.(total);
    if (rows.length < ORDER_REPORT_BATCH_SIZE) break;
    from += ORDER_REPORT_BATCH_SIZE;
  }

  if (total === 0) return 0;

  const blob = new Blob([chunks.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return total;
}

export function useFinanceReport(filter: ReportFilter) {
  return useQuery({
    queryKey: ['admin-report-finance', filter],
    queryFn: async () => {
      // Server-side aggregation by payment_method × status — only ~10-30 rows back
      const { data, error } = await (supabase as any).rpc('admin_finance_summary', {
        from_ts: filter.from,
        to_ts: filter.to,
      });
      if (error) throw error;
      return (data ?? []) as Array<{
        payment_method: string; status: string; order_count: number;
        gross_total: number; delivery_fees: number; platform_fees: number;
      }>;
    },
  });
}

export function useRiderReport(filter: ReportFilter) {
  return useQuery({
    queryKey: ['admin-report-riders', filter],
    queryFn: async () => {
      // Server-side aggregation — one row per rider, not per order
      const { data, error } = await (supabase as any).rpc('admin_rider_report', {
        from_ts: filter.from,
        to_ts: filter.to,
      });
      if (error) throw error;
      return ((data ?? []) as any[]).map((r) => ({
        rider_id: r.rider_id as string,
        total: Number(r.total_assignments),
        delivered: Number(r.delivered),
        cancelled: Number(r.cancelled),
        payout: Number(r.payout),
      }));
    },
  });
}
