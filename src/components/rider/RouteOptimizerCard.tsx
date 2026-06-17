import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Route, MapPin, Navigation } from 'lucide-react';

interface Props { riderId: string }

export default function RouteOptimizerCard({ riderId }: Props) {
  const { data: stops = [], isLoading } = useQuery({
    queryKey: ['rider-route', riderId],
    enabled: !!riderId,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('optimize_rider_route', { p_rider_id: riderId });
      if (error) throw error;
      return data || [];
    },
  });

  if (isLoading || stops.length < 2) return null;
  const totalKm = stops.reduce((a: number, s: any) => a + Number(s.leg_km || 0), 0);

  return (
    <div className="rounded-2xl border bg-gradient-to-br from-emerald-50 to-teal-50 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Route className="w-4 h-4 text-emerald-600" />
          <span className="text-sm font-bold text-emerald-900">🚀 Optimized Route ({stops.length} stops)</span>
        </div>
        <span className="text-xs font-bold text-emerald-700">~{totalKm.toFixed(1)} km</span>
      </div>
      <ol className="space-y-1">
        {stops.map((s: any, i: number) => (
          <li key={s.order_id} className="flex items-center gap-2 text-xs">
            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-[10px]">{i + 1}</span>
            <span className="font-semibold">{s.order_code}</span>
            <span className="text-zinc-500">· {Number(s.leg_km).toFixed(1)} km</span>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`}
              target="_blank" rel="noreferrer"
              className="ml-auto p-1 rounded hover:bg-white/60"
            >
              <Navigation className="w-3.5 h-3.5 text-emerald-700" />
            </a>
          </li>
        ))}
      </ol>
      <p className="text-[10px] text-emerald-700 flex items-center gap-1">
        <MapPin className="w-3 h-3" /> Nearest-neighbor TSP — সবচেয়ে কম দূরত্বে সব deliver।
      </p>
    </div>
  );
}
