import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { MapPin, Package, Navigation } from 'lucide-react';

type Stop = {
  order_id: string;
  order_code: string;
  stop_type: 'pickup' | 'dropoff';
  stop_label: string;
  stop_lat: number | null;
  stop_lng: number | null;
  dist_km: number | null;
  status: string;
};

export default function NextStopCard({ userId }: { userId: string }) {
  const { data: stops = [] } = useQuery({
    queryKey: ['rider-route', userId],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_rider_route_order', {
        p_rider_user_id: userId,
      });
      if (error) throw error;
      return (data || []) as Stop[];
    },
  });

  if (!stops.length) return null;
  const next = stops[0];
  const remaining = stops.slice(1);

  const mapsUrl = next.stop_lat && next.stop_lng
    ? `https://www.google.com/maps/dir/?api=1&destination=${next.stop_lat},${next.stop_lng}`
    : null;

  return (
    <div className="bg-gradient-to-br from-[#D6246E] to-[#a01854] text-white rounded-2xl p-4 shadow-lg shadow-rose-200">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[11px] font-semibold uppercase tracking-wide opacity-90">
          🧭 Next Stop · {stops.length}টি বাকি
        </div>
        {next.dist_km != null && (
          <div className="text-xs font-bold bg-white/20 px-2 py-0.5 rounded-full">
            ~{next.dist_km.toFixed(1)} km
          </div>
        )}
      </div>
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
          {next.stop_type === 'pickup' ? (
            <Package className="w-5 h-5" />
          ) : (
            <MapPin className="w-5 h-5" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase opacity-80">
            {next.stop_type === 'pickup' ? 'Pickup' : 'Drop'} · #{next.order_code}
          </div>
          <div className="font-bold truncate">{next.stop_label}</div>
        </div>
        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white text-[#D6246E] rounded-xl px-3 py-2 text-xs font-bold flex items-center gap-1 shrink-0"
          >
            <Navigation className="w-3.5 h-3.5" /> Go
          </a>
        )}
      </div>

      {remaining.length > 0 && (
        <div className="mt-3 pt-3 border-t border-white/20 space-y-1.5">
          {remaining.slice(0, 3).map((s, i) => (
            <div key={`${s.order_id}-${s.stop_type}`} className="flex items-center gap-2 text-xs">
              <span className="opacity-70 w-4">{i + 2}.</span>
              <span className="opacity-80">{s.stop_type === 'pickup' ? '📦' : '📍'}</span>
              <span className="truncate flex-1">{s.stop_label}</span>
              {s.dist_km != null && (
                <span className="opacity-70 text-[10px]">{s.dist_km.toFixed(1)}km</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
