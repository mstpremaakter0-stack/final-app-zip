import { useState, useMemo } from 'react';
import { useRiderCtx } from './RiderLayout';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Package, TrendingUp, MapPin, Search, ChevronRight, History, CheckCircle2, XCircle } from 'lucide-react';

type Range = 'today' | 'week' | 'month' | 'all';

export default function RiderHistory() {
  const { rider } = useRiderCtx();
  const [range, setRange] = useState<Range>('week');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(50);

  const fromDate = () => {
    if (range === 'all') return null;
    const d = new Date();
    if (range === 'today') d.setHours(0, 0, 0, 0);
    else if (range === 'week') d.setDate(d.getDate() - 7);
    else d.setDate(d.getDate() - 30);
    return d.toISOString();
  };

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['rider-history', rider.id, range, limit],
    queryFn: async () => {
      let q = supabase
        .from('online_orders')
        .select('id, order_code, customer_name, customer_address, customer_phone, total, payment_method, status, distance_km, delivered_at, cancelled_at, created_at, delivery_proof_url, restaurants:restaurant_id(name)')
        .eq('rider_id', rider.id)
        .in('status', ['delivered', 'cancelled'])
        .order('delivered_at', { ascending: false, nullsFirst: false })
        .limit(limit);
      const from = fromDate();
      if (from) q = q.gte('created_at', from);
      const { data } = await q;
      return data || [];
    },
  });

  const { data: ledger = [] } = useQuery({
    queryKey: ['rider-history-ledger', rider.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('rider_cod_ledger')
        .select('online_order_id, earning, amount')
        .eq('rider_id', rider.id);
      return data || [];
    },
  });

  const earningMap = useMemo(() => {
    const m = new Map<string, { earning: number; cod: number }>();
    for (const l of ledger as any[]) m.set(l.online_order_id, { earning: Number(l.earning), cod: Number(l.amount) });
    return m;
  }, [ledger]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders;
    return (orders as any[]).filter(
      (o) =>
        String(o.order_code || '').toLowerCase().includes(q) ||
        String(o.customer_name || '').toLowerCase().includes(q),
    );
  }, [orders, query]);

  const delivered = (filtered as any[]).filter((o) => o.status === 'delivered');
  const totalEarning = delivered.reduce((s, o) => s + (earningMap.get(o.id)?.earning || 0), 0);
  const totalKm = delivered.reduce((s, o) => s + Number(o.distance_km || 0), 0);

  return (
    <div className="px-4 space-y-4 pb-6">
      {/* Summary */}
      <div className="relative z-10 bg-gradient-to-br from-[#D6246E] to-[#7c1140] text-white rounded-3xl p-5 shadow-xl shadow-rose-200 overflow-hidden">
        <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10" />
        <div className="relative">
          <div className="flex items-center gap-2 text-white/80 text-xs">
            <History className="w-3.5 h-3.5" /> ডেলিভারি History
          </div>
          <div className="text-4xl font-bold mt-1">{delivered.length}</div>
          <div className="text-xs text-white/70 mt-1">
            {range === 'today' ? 'আজকের' : range === 'week' ? '৭ দিনের' : range === 'month' ? '৩০ দিনের' : 'সর্বমোট'} ডেলিভারি
          </div>
          <div className="flex gap-4 mt-3 text-xs">
            <div>
              <div className="text-white/70">আয়</div>
              <div className="font-bold text-base">৳{totalEarning.toFixed(0)}</div>
            </div>
            <div>
              <div className="text-white/70">দূরত্ব</div>
              <div className="font-bold text-base">{totalKm.toFixed(1)} km</div>
            </div>
          </div>
        </div>
      </div>

      {/* Range */}
      <Tabs value={range} onValueChange={(v) => setRange(v as Range)}>
        <TabsList className="grid grid-cols-4 bg-white border border-zinc-100 p-1 rounded-2xl w-full h-auto shadow-sm">
          <TabsTrigger value="today" className="rounded-xl text-xs data-[state=active]:bg-[#D6246E] data-[state=active]:text-white">আজ</TabsTrigger>
          <TabsTrigger value="week" className="rounded-xl text-xs data-[state=active]:bg-[#D6246E] data-[state=active]:text-white">সপ্তাহ</TabsTrigger>
          <TabsTrigger value="month" className="rounded-xl text-xs data-[state=active]:bg-[#D6246E] data-[state=active]:text-white">মাস</TabsTrigger>
          <TabsTrigger value="all" className="rounded-xl text-xs data-[state=active]:bg-[#D6246E] data-[state=active]:text-white">সব</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Order code বা কাস্টমার নাম..."
          className="pl-9 bg-white border-zinc-200 rounded-xl"
        />
      </div>

      {/* List */}
      <div className="space-y-2.5">
        {isLoading ? (
          <div className="text-center text-xs text-zinc-500 py-8">লোড হচ্ছে...</div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-2xl border border-zinc-100 p-8 text-center">
            <div className="text-4xl mb-2">📭</div>
            <div className="text-sm font-semibold text-zinc-700">কোনো history নেই</div>
            <div className="text-xs text-zinc-500 mt-1">এই range-এ কোনো ডেলিভারি পাওয়া যায়নি</div>
          </div>
        ) : (
          filtered.map((o: any) => {
            const isCod = o.payment_method === 'cod';
            const isDelivered = o.status === 'delivered';
            const earn = earningMap.get(o.id)?.earning || 0;
            const when = o.delivered_at || o.cancelled_at || o.created_at;
            return (
              <Link key={o.id} to={`/rider/order/${o.id}`}>
                <div className="bg-white rounded-2xl border border-zinc-100 p-3.5 shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-start gap-3">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${isDelivered ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
                      {isDelivered ? <CheckCircle2 className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-bold text-sm text-zinc-900">#{o.order_code}</div>
                        <div className="text-sm font-semibold text-[#D6246E]">৳{Number(o.total).toFixed(0)}</div>
                      </div>
                      <div className="text-xs text-zinc-600 truncate">{o.customer_name}</div>
                      <div className="text-[11px] text-zinc-400 flex items-center gap-1 truncate">
                        <MapPin className="w-2.5 h-2.5 shrink-0" />{o.customer_address}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        <Badge variant={isDelivered ? 'default' : 'destructive'} className="text-[9px] h-4 px-1.5">
                          {isDelivered ? 'Delivered ✓' : 'Cancelled'}
                        </Badge>
                        <Badge variant={isCod ? 'secondary' : 'outline'} className="text-[9px] h-4 px-1.5">
                          {isCod ? 'COD' : 'Paid'}
                        </Badge>
                        {o.distance_km != null && (
                          <span className="text-[10px] text-zinc-500">{Number(o.distance_km).toFixed(1)} km</span>
                        )}
                        {earn > 0 && (
                          <span className="text-[10px] text-amber-700 font-semibold">+৳{earn.toFixed(0)} কমিশন</span>
                        )}
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-1">
                        {when ? new Date(when).toLocaleString('bn-BD') : ''}
                      </div>
                    </div>
                    {o.delivery_proof_url && (
                      <img src={o.delivery_proof_url} alt="proof" className="w-12 h-12 rounded-lg object-cover shrink-0" />
                    )}
                    <ChevronRight className="w-4 h-4 text-zinc-300 shrink-0 self-center" />
                  </div>
                </div>
              </Link>
            );
          })
        )}
      </div>

      {filtered.length >= limit && (
        <Button
          variant="outline"
          className="w-full border-zinc-200 rounded-xl"
          onClick={() => setLimit((l) => l + 50)}
        >
          আরও দেখুন
        </Button>
      )}
    </div>
  );
}
