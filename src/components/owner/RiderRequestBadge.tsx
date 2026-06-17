import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Clock, CheckCircle2, XCircle, Bike } from 'lucide-react';

interface Props { orderId: string }

type Req = {
  id: string;
  rider_id: string;
  status: string;
  sent_at: string;
  expires_at: string;
  responded_at: string | null;
  rider?: { name: string; phone: string } | null;
};

export function RiderRequestBadge({ orderId }: Props) {
  const [tick, setTick] = useState(0);
  useEffect(() => { const i = setInterval(() => setTick((t) => t + 1), 1000); return () => clearInterval(i); }, []);

  const { data: requests = [] } = useQuery<Req[]>({
    queryKey: ['order-rider-requests', orderId],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('rider_order_requests')
        .select('id, rider_id, status, sent_at, expires_at, responded_at, riders!inner(name, phone)')
        .eq('online_order_id', orderId)
        .order('sent_at', { ascending: false })
        .limit(5);
      return (data || []).map((r: any) => ({ ...r, rider: r.riders }));
    },
  });

  if (requests.length === 0) return null;

  const latest = requests[0];
  const accepted = requests.find((r) => r.status === 'accepted');
  const rejected = requests.filter((r) => r.status === 'rejected');

  if (accepted) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-green-500/15 text-green-700 dark:text-green-300 border border-green-500/30">
        <CheckCircle2 className="w-3 h-3" /> {accepted.rider?.name} accept করেছেন
      </span>
    );
  }

  if (latest.status === 'pending') {
    const secLeft = Math.max(0, Math.floor((new Date(latest.expires_at).getTime() - Date.now()) / 1000));
    const danger = secLeft <= 10;
    void tick;
    return (
      <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${danger ? 'bg-red-500/15 text-red-700 border-red-500/30 animate-pulse' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'}`}>
        <Clock className="w-3 h-3" /> {latest.rider?.name} এর অপেক্ষায় {secLeft}s
        {rejected.length > 0 && <span className="opacity-70">· {rejected.length} reject</span>}
      </span>
    );
  }

  // all rejected / expired
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30">
      <XCircle className="w-3 h-3" /> কোনো রাইডার নেয়নি · আবার ডাকুন
    </span>
  );
}

export function RiderInfoBadge({ riderId }: { riderId: string }) {
  const { data: rider } = useQuery({
    queryKey: ['rider-info', riderId],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('riders').select('name, phone, current_lat, current_lng, is_online')
        .eq('id', riderId).maybeSingle();
      return data;
    },
  });
  if (!rider) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
      <Bike className="w-3 h-3" /> {rider.name}
      <a href={`tel:${rider.phone}`} className="ml-1 underline">কল</a>
    </span>
  );
}
