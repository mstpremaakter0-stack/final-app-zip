import { useEffect, useRef, useState } from 'react';
import { useRiderCtx } from './RiderLayout';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { MapPin, Package, TrendingUp, Wallet, ChevronRight, Bike, Clock, WifiOff, RefreshCcw, Flame } from 'lucide-react';
import SOSButton from '@/components/rider/SOSButton';
import NextStopCard from '@/components/rider/NextStopCard';
import IncomingRequestModal from '@/components/rider/IncomingRequestModal';
import RouteOptimizerCard from '@/components/rider/RouteOptimizerCard';
import RiderScoreCard from '@/components/rider/RiderScoreCard';
import RiderBoostCard from '@/components/rider/RiderBoostCard';
import { useOfflineQueue } from '@/hooks/useOfflineQueue';

function CountdownBadge({ expiresAt }: { expiresAt: string }) {
  const [left, setLeft] = useState(Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)));
  useEffect(() => {
    const t = setInterval(() => {
      setLeft(Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(t);
  }, [expiresAt]);
  const danger = left <= 10;
  return (
    <div className={`flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full ${danger ? 'bg-red-100 text-red-700 animate-pulse' : 'bg-zinc-100 text-zinc-700'}`}>
      <Clock className="w-3 h-3" />{left}s
    </div>
  );
}

const haversineKm = (a: [number, number], b: [number, number]) => {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const la1 = (a[0] * Math.PI) / 180;
  const la2 = (b[0] * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

export default function RiderDashboard() {
  const { rider } = useRiderCtx();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { online, queue, flush, flushing } = useOfflineQueue();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const seenReqIds = useRef<Set<string>>(new Set());
  const loopRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { data: requests = [] } = useQuery({
    queryKey: ['rider-requests', rider.id],
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data } = await supabase
        .from('rider_order_requests')
        .select('*, online_orders!inner(id, order_code, customer_name, customer_phone, customer_address, customer_lat, customer_lng, total, payment_method, restaurant_id, distance_km, restaurants:restaurant_id(name, phone, address, latitude, longitude))')
        .eq('rider_id', rider.id).eq('status', 'pending')
        .gt('expires_at', new Date().toISOString())
        .order('sent_at', { ascending: false });
      return data || [];
    },
  });

  const { data: activeOrders = [] } = useQuery({
    queryKey: ['rider-active', rider.id],
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data } = await supabase
        .from('online_orders')
        .select('id, order_code, customer_name, customer_phone, customer_address, customer_lat, customer_lng, total, payment_method, status, restaurant_id')
        .eq('rider_id', rider.id).in('status', ['confirmed', 'preparing', 'ready', 'picked_up', 'on_the_way'])
        .order('rider_assigned_at', { ascending: false });
      return data || [];
    },
  });

  // Play the SAME chime as owner side, looping every 10s while requests are pending.
  // Stops the moment all pending requests are gone (accept/reject/timeout).
  const playChime = () => {
    try {
      if (!audioRef.current) audioRef.current = new Audio('/sounds/new-order.mp3');
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
      if ('vibrate' in navigator) navigator.vibrate([200, 100, 200]);
    } catch {}
  };
  const stopChimeLoop = () => {
    if (loopRef.current) { clearInterval(loopRef.current); loopRef.current = null; }
    try { audioRef.current?.pause(); if (audioRef.current) audioRef.current.currentTime = 0; } catch {}
  };

  useEffect(() => {
    const newOnes = requests.filter((r: any) => !seenReqIds.current.has(r.id));
    if (newOnes.length && rider.is_online) {
      newOnes.forEach((r: any) => seenReqIds.current.add(r.id));
      playChime();
      toast.success(`🛵 ${newOnes.length}টি নতুন order request`);
    }
    // Loop every 10s while there is at least one pending request
    if (requests.length > 0 && rider.is_online) {
      if (!loopRef.current) {
        loopRef.current = setInterval(() => { playChime(); }, 10_000);
      }
    } else {
      stopChimeLoop();
    }
    return () => { /* cleanup handled on next run / unmount */ };
  }, [requests, rider.is_online]);

  useEffect(() => () => stopChimeLoop(), []);


  useEffect(() => {
    const ch = supabase
      .channel(`rider-${rider.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rider_order_requests', filter: `rider_id=eq.${rider.id}` },
        () => qc.invalidateQueries({ queryKey: ['rider-requests', rider.id] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [rider.id, qc]);

  const accept = async (reqId: string, orderId: string) => {
    const { data, error } = await (supabase as any).rpc('rider_accept_request', { p_request_id: reqId });
    if (error) return toast.error(error.message);
    const res = data as any;
    if (!res?.ok) {
      return toast.error(res?.message || (
        res?.reason === 'cooldown' ? 'শেষ ডেলিভারির পর ৫ মিনিট অপেক্ষা করুন'
        : res?.reason === 'at_capacity' ? `সর্বোচ্চ ${rider.max_concurrent}টি একসাথে accept করা যাবে`
        : res?.reason === 'already_assigned' ? 'অর্ডার অন্য রাইডার নিয়েছে'
        : res?.reason === 'expired' ? 'Request expired হয়ে গেছে'
        : 'Accept ব্যর্থ'));
    }
    toast.success(`✅ Accepted · ${res.total_km} km · ৳${res.delivery_charge}`);
    qc.invalidateQueries({ queryKey: ['rider-requests', rider.id] });
    qc.invalidateQueries({ queryKey: ['rider-active', rider.id] });
    // Auto-navigate so rider sees pickup/on-the-way/deliver buttons immediately
    nav(`/rider/order/${orderId}`);
  };

  const reject = async (reqId: string) => {
    // Scored reject: penalizes rider score + auto-broadcasts to next batch
    await (supabase as any).rpc('rider_reject_request', { p_request_id: reqId });
    qc.invalidateQueries({ queryKey: ['rider-requests', rider.id] });
  };

  return (
    <div className="px-4 space-y-4">
      <IncomingRequestModal
        request={rider.is_online ? (requests[0] || null) : null}
        rider={rider}
        onAccept={accept}
        onReject={reject}
      />

      {/* Offline banner */}
      {(!online || queue.length > 0) && (
        <div className={`rounded-2xl p-3 flex items-center gap-2 text-xs font-semibold ${online ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-red-50 text-red-800 border border-red-200'}`}>
          <WifiOff className="w-4 h-4 shrink-0" />
          <div className="flex-1">
            {online ? `${queue.length}টি queued action sync হচ্ছে...` : 'আপনি offline — actions queue হবে'}
          </div>
          {online && queue.length > 0 && (
            <button onClick={() => flush()} disabled={flushing} className="bg-white px-2 py-1 rounded-lg text-[10px] flex items-center gap-1">
              <RefreshCcw className={`w-3 h-3 ${flushing ? 'animate-spin' : ''}`} /> Sync
            </button>
          )}
        </div>
      )}

      <RiderScoreCard rider={rider} />
      <RiderBoostCard riderId={rider.id} />
      <RouteOptimizerCard riderId={rider.id} />

      {/* Stat cards floating over header */}
      <div className="grid grid-cols-3 gap-2.5 relative z-10">
        <StatCard icon={Package} label="ডেলিভারি" value={rider.total_deliveries} color="bg-blue-50 text-blue-600" />
        <StatCard icon={Wallet} label="COD" value={`৳${Number(rider.total_cod_collected).toFixed(0)}`} color="bg-amber-50 text-amber-600" />
        <StatCard icon={TrendingUp} label="আয়" value={`৳${Number(rider.total_earnings).toFixed(0)}`} color="bg-rose-50 text-[#D6246E]" highlight />
      </div>

      {/* Demand heatmap entry */}
      <Link to="/rider/heatmap" className="block">
        <div className="bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-2xl p-3.5 shadow-md flex items-center gap-3 hover:shadow-lg transition-shadow">
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
            <Flame className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <div className="font-bold text-sm">🔥 Demand Heatmap</div>
            <div className="text-[11px] text-white/85">কোথায় বেশি order — সেখানে গিয়ে দাঁড়ান</div>
          </div>
          <ChevronRight className="w-4 h-4 opacity-80" />
        </div>
      </Link>


      {!rider.is_online && (
        <div className="bg-white border border-rose-100 rounded-2xl p-5 text-center shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-full bg-rose-50 flex items-center justify-center mb-2">
            <Bike className="w-7 h-7 text-[#D6246E]" />
          </div>
          <div className="text-sm font-semibold text-zinc-800">আপনি এখন offline</div>
          <div className="text-xs text-zinc-500 mt-1">নতুন অর্ডার পেতে উপরের toggle অন করুন</div>
        </div>
      )}

      {/* New requests */}
      {requests.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-800">🚨 নতুন Request</h2>
            <span className="text-[11px] font-semibold bg-rose-100 text-[#D6246E] px-2 py-0.5 rounded-full">{requests.length}</span>
          </div>
          {requests.map((r: any) => {
            const o = r.online_orders;
            const rest = o?.restaurants;
            const distR2Rest = (rider.current_lat && rest?.latitude)
              ? haversineKm([rider.current_lat, rider.current_lng!], [Number(rest.latitude), Number(rest.longitude)])
              : null;
            const distRest2Cust = (rest?.latitude && o.customer_lat)
              ? haversineKm([Number(rest.latitude), Number(rest.longitude)], [Number(o.customer_lat), Number(o.customer_lng)])
              : null;
            const totalKm = (distR2Rest != null && distRest2Cust != null) ? (distR2Rest + distRest2Cust) : null;
            const isCod = o.payment_method === 'cod';
            return (
              <div key={r.id} className="bg-white rounded-2xl shadow-md border border-rose-200 overflow-hidden animate-in fade-in slide-in-from-bottom-2">
                <div className="p-4 space-y-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="text-[10px] text-zinc-400 uppercase tracking-wide">Order ID</div>
                      <div className="font-bold text-zinc-900">#{o.order_code}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <CountdownBadge expiresAt={r.expires_at} />
                      <div className={`px-3 py-1 rounded-full text-[11px] font-bold ${isCod ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
                        {isCod ? 'COD' : 'Paid'} ৳{Number(o.total).toFixed(0)}
                      </div>
                    </div>
                  </div>

                  {/* Restaurant pickup */}
                  {rest && (
                    <div className="flex items-start gap-2 bg-rose-50/60 rounded-xl p-2.5">
                      <div className="w-7 h-7 rounded-lg bg-white flex items-center justify-center shrink-0">
                        <Package className="w-3.5 h-3.5 text-[#D6246E]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[10px] text-zinc-500 uppercase">Pickup · Restaurant</div>
                        <div className="text-sm font-bold text-zinc-900 truncate">{rest.name}</div>
                        <div className="text-[11px] text-zinc-600 truncate">{rest.address}</div>
                        {rest.phone && (
                          <a href={`tel:${rest.phone}`} className="text-[11px] font-semibold text-[#D6246E]">📞 {rest.phone}</a>
                        )}
                      </div>
                      {distR2Rest != null && (
                        <div className="text-[10px] font-bold text-zinc-700 shrink-0">~{distR2Rest.toFixed(1)} km</div>
                      )}
                    </div>
                  )}

                  {/* Customer drop */}
                  <div className="flex items-start gap-2 bg-zinc-50 rounded-xl p-2.5">
                    <div className="w-7 h-7 rounded-lg bg-white flex items-center justify-center shrink-0">
                      <MapPin className="w-3.5 h-3.5 text-[#D6246E]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] text-zinc-500 uppercase">Drop · Customer</div>
                      <div className="text-sm font-bold text-zinc-900 truncate">{o.customer_name}</div>
                      <div className="text-[11px] text-zinc-600 truncate">{o.customer_address}</div>
                      {o.customer_phone && (
                        <a href={`tel:${o.customer_phone}`} className="text-[11px] font-semibold text-[#D6246E]">📞 {o.customer_phone}</a>
                      )}
                    </div>
                    {distRest2Cust != null && (
                      <div className="text-[10px] font-bold text-zinc-700 shrink-0">~{distRest2Cust.toFixed(1)} km</div>
                    )}
                  </div>

                  {totalKm != null && (
                    <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-700 bg-amber-50 rounded-lg px-3 py-1.5">
                      <span>মোট দূরত্ব</span>
                      <span className="text-[#D6246E] font-bold">{totalKm.toFixed(1)} km</span>
                    </div>
                  )}

                  <div className="flex gap-2 pt-1">
                    <Button onClick={() => reject(r.id)} variant="outline" className="flex-1 border-zinc-200 text-zinc-600 rounded-xl">
                      Reject
                    </Button>
                    <Button onClick={() => accept(r.id, o.id)} className="flex-1 bg-[#D6246E] hover:bg-[#a01854] rounded-xl shadow-md shadow-rose-200">
                      Accept
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Next stop (route order across all active orders) */}
      {activeOrders.length > 0 && <NextStopCard userId={rider.user_id} />}

      {/* Active orders — grouped by restaurant for batching */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-zinc-800">📦 Active Orders</h2>
          <span className="text-[11px] text-zinc-500">{activeOrders.length}/{rider.max_concurrent}</span>
        </div>
        {activeOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-zinc-100 p-6 text-center">
            <div className="text-3xl mb-2">📭</div>
            <div className="text-xs text-zinc-500">কোনো active order নেই</div>
          </div>
        ) : (
          (() => {
            const groups = new Map<string, any[]>();
            for (const o of activeOrders) {
              const k = o.restaurant_id || 'unknown';
              if (!groups.has(k)) groups.set(k, []);
              groups.get(k)!.push(o);
            }
            return Array.from(groups.entries()).map(([rid, list]) => (
              <div key={rid} className={list.length > 1 ? 'rounded-2xl border-2 border-dashed border-[#D6246E]/40 bg-rose-50/30 p-2 space-y-2' : 'space-y-2'}>
                {list.length > 1 && (
                  <div className="flex items-center justify-between px-1 pt-0.5">
                    <span className="text-[10px] font-bold text-[#D6246E] flex items-center gap-1">
                      🔀 BATCH · {list.length}টি order একই রেস্টুরেন্ট
                    </span>
                    <span className="text-[10px] font-semibold text-zinc-600">
                      মোট ৳{list.reduce((s, x) => s + Number(x.total || 0), 0).toFixed(0)}
                    </span>
                  </div>
                )}
                {list.map((o: any) => (
                  <Link key={o.id} to={`/rider/order/${o.id}`}>
                    <div className="bg-white rounded-2xl border border-zinc-100 p-3.5 shadow-sm hover:shadow-md transition-shadow flex items-center gap-3">
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${o.status === 'ready' ? 'bg-amber-50 text-amber-600' : 'bg-green-50 text-green-600'}`}>
                        {o.status === 'ready' ? '🍽️' : '🛵'}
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
                      </div>
                      <ChevronRight className="w-4 h-4 text-zinc-300 shrink-0" />
                    </div>
                  </Link>
                ))}
              </div>
            ));
          })()
        )}
      </div>


      <SOSButton riderId={rider.id} />
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color, highlight }: any) {
  return (
    <div className={`bg-white rounded-2xl p-3 shadow-sm border ${highlight ? 'border-rose-200' : 'border-zinc-100'}`}>
      <div className={`w-8 h-8 rounded-lg ${color} flex items-center justify-center mb-1.5`}>
        <Icon className="w-4 h-4" />
      </div>
      <div className="text-[10px] text-zinc-500 leading-tight">{label}</div>
      <div className="font-bold text-sm text-zinc-900 leading-tight mt-0.5">{value}</div>
    </div>
  );
}
