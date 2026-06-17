import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useRiderCtx } from './RiderLayout';
import { Flame, RefreshCw, ArrowLeft, MapPin, Bike, Package, AlertTriangle, Navigation } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState } from 'react';

type Area = {
  restaurant_id: string;
  restaurant_name: string;
  area_name?: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  order_count: number;
  nearby_riders: number;
  gap: number;
};

export default function RiderHeatmap() {
  const { rider } = useRiderCtx();
  const [minutes, setMinutes] = useState(30);

  const { data: areas = [], isFetching, refetch, dataUpdatedAt, error } = useQuery({
    queryKey: ['rider-demand-areas', minutes],
    refetchInterval: 120_000, // প্রতি ২ মিনিটে
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_rider_demand_areas', { p_minutes: minutes });
      if (error) throw error;
      const rows = (data || []) as Area[];
      return rows
        .map((r) => ({ ...r, gap: r.gap ?? ((r.order_count || 0) - (r.nearby_riders || 0)) }))
        .sort((a, b) => b.gap - a.gap || b.order_count - a.order_count);
    },
  });

  const totalOrders = areas.reduce((s, a) => s + (a.order_count || 0), 0);
  const hotCount = areas.filter((a) => a.gap >= 2).length;
  const lastUpdated = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit', hour12: true })
    : '—';

  const openMaps = (a: Area) => {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${a.latitude},${a.longitude}&travelmode=driving`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="p-3 space-y-3 pb-20">
      <div className="flex items-center justify-between">
        <Link to="/rider" className="flex items-center gap-1 text-sm text-zinc-600">
          <ArrowLeft className="w-4 h-4" /> ফিরে যান
        </Link>
        <button onClick={() => refetch()} className="text-xs text-[#D6246E] flex items-center gap-1">
          <RefreshCw className={`w-3 h-3 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Hero */}
      <div className="bg-gradient-to-br from-[#D6246E] to-[#a01854] text-white rounded-2xl p-4 shadow-lg">
        <div className="flex items-center gap-2 text-sm font-bold">
          <Flame className="w-5 h-5" /> Rider কম এলাকা — Live
        </div>
        <p className="text-[11px] text-white/80 mt-1">
          রেস্টুরেন্ট location থেকে active order বেশি কিন্তু nearby rider কম এমন এলাকা দেখুন।
        </p>
        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="bg-white/15 rounded-lg p-2">
            <div className="text-[10px] text-white/70 flex items-center gap-1"><Package className="w-3 h-3" /> Active</div>
            <div className="text-lg font-bold">{totalOrders}</div>
          </div>
          <div className="bg-white/15 rounded-lg p-2">
            <div className="text-[10px] text-white/70 flex items-center gap-1"><MapPin className="w-3 h-3" /> Areas</div>
            <div className="text-lg font-bold">{areas.length}</div>
          </div>
          <div className="bg-white/15 rounded-lg p-2">
            <div className="text-[10px] text-white/70 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> Short</div>
            <div className="text-lg font-bold">{hotCount}</div>
          </div>
        </div>
        <p className="text-[10px] text-white/70 mt-2">প্রতি ২ মিনিটে auto refresh · শেষবার: {lastUpdated}</p>
      </div>

      {/* Window */}
      <div className="flex gap-2">
        {[15, 30, 60].map((m) => (
          <button
            key={m}
            onClick={() => setMinutes(m)}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border ${
              minutes === m ? 'bg-[#D6246E] text-white border-[#D6246E]' : 'bg-white text-zinc-600 border-zinc-200'
            }`}
          >
            শেষ {m} মিনিট
          </button>
        ))}
      </div>

      {/* List */}
      <div className="space-y-2">
        {error && (
          <div className="text-center text-xs text-destructive py-4 bg-card rounded-2xl border border-destructive/20">
            Demand list লোড হয়নি — login/permission বা network check করুন।
          </div>
        )}

        {areas.length === 0 && !isFetching && !error && (
          <div className="text-center text-xs text-zinc-500 py-8 bg-white rounded-2xl border border-zinc-100">
            🎉 এই মুহূর্তে rider shortage নেই — active order অনুযায়ী।
          </div>
        )}

        {areas.map((a, i) => {
          const hot = a.gap >= 2;
          const warn = a.gap >= 1 && a.gap < 2;
          const tone = hot
            ? 'border-red-300 bg-red-50'
            : warn
            ? 'border-orange-200 bg-orange-50'
            : 'border-zinc-200 bg-white';
          const badgeTone = hot
            ? 'bg-red-600 text-white'
            : warn
            ? 'bg-orange-500 text-white'
            : 'bg-zinc-200 text-zinc-700';
          const label = hot ? '🔥 Rider কম · দ্রুত যান' : warn ? '⚠️ Demand বেশি' : '✅ Balanced';

          return (
            <div key={a.restaurant_id} className={`rounded-2xl border p-3 shadow-sm ${tone}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-bold text-zinc-400">#{i + 1}</span>
                    <h3 className="font-bold text-sm truncate">{a.area_name || a.restaurant_name}</h3>
                  </div>
                  <p className="text-[11px] text-zinc-500 truncate mt-0.5">{a.restaurant_name}</p>
                  {a.address && (
                    <p className="text-[11px] text-zinc-600 mt-0.5 flex items-start gap-1">
                      <MapPin className="w-3 h-3 mt-0.5 shrink-0" />
                      <span className="line-clamp-2">{a.address}</span>
                    </p>
                  )}
                </div>
                <span className={`text-[10px] font-semibold rounded-full px-2 py-0.5 shrink-0 ${badgeTone}`}>
                  {label}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 mt-3">
                <div className="bg-white/70 rounded-lg p-2 text-center">
                  <div className="text-[10px] text-zinc-500 flex items-center justify-center gap-0.5"><Package className="w-3 h-3" /> Order</div>
                  <div className="text-base font-bold text-zinc-900">{a.order_count}</div>
                </div>
                <div className="bg-white/70 rounded-lg p-2 text-center">
                  <div className="text-[10px] text-zinc-500 flex items-center justify-center gap-0.5"><Bike className="w-3 h-3" /> Rider</div>
                  <div className={`text-base font-bold ${a.nearby_riders === 0 ? 'text-red-600' : 'text-zinc-900'}`}>
                    {a.nearby_riders}
                  </div>
                </div>
                <div className="bg-white/70 rounded-lg p-2 text-center">
                  <div className="text-[10px] text-zinc-500">Gap</div>
                  <div className={`text-base font-bold ${a.gap > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                    {a.gap > 0 ? `+${a.gap}` : a.gap}
                  </div>
                </div>
              </div>

              <button
                onClick={() => openMaps(a)}
                className="mt-2.5 w-full bg-[#D6246E] text-white text-xs font-semibold py-2 rounded-lg flex items-center justify-center gap-1.5 active:opacity-80"
              >
                <Navigation className="w-3.5 h-3.5" /> এই এলাকায় যান (Map)
              </button>
            </div>
          );
        })}
      </div>

      {rider?.current_lat && rider?.current_lng && (
        <p className="text-center text-[10px] text-zinc-400 pt-2">
          আপনার বর্তমান অবস্থান: {Number(rider.current_lat).toFixed(4)}, {Number(rider.current_lng).toFixed(4)}
        </p>
      )}
    </div>
  );
}
