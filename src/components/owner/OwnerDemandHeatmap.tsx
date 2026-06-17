import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Flame, MapPin } from 'lucide-react';

type Zone = {
  lat_bucket: number;
  lng_bucket: number;
  order_count: number;
  total_value: number;
};

export default function OwnerDemandHeatmap({ restaurantId, days = 7 }: { restaurantId?: string | null; days?: number }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ['demand-zones', restaurantId ?? 'all', days],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_demand_zones', {
        p_days: days,
        p_restaurant_id: restaurantId ?? null,
      });
      if (error) throw error;
      return (data || []) as Zone[];
    },
    staleTime: 60_000,
  });

  const top = data.slice(0, 10);
  const max = top[0]?.order_count || 1;

  return (
    <Card>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-sm flex items-center gap-2">
          <Flame className="h-4 w-4 text-orange-500" /> Demand Heat-Map · গত {days} দিন
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-0 space-y-2">
        {isLoading && <p className="text-xs text-muted-foreground">লোড হচ্ছে...</p>}
        {!isLoading && top.length === 0 && <p className="text-xs text-muted-foreground">এখনো যথেষ্ট ডেটা নেই</p>}
        {top.map((z, i) => {
          const pct = Math.round((z.order_count / max) * 100);
          const mapsHref = `https://www.google.com/maps/search/?api=1&query=${z.lat_bucket},${z.lng_bucket}`;
          return (
            <a
              key={`${z.lat_bucket}-${z.lng_bucket}`}
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="block group"
            >
              <div className="flex items-center justify-between text-xs mb-0.5">
                <span className="flex items-center gap-1 font-medium">
                  <MapPin className="h-3 w-3" /> Zone #{i + 1}
                  <span className="text-muted-foreground font-mono">
                    {z.lat_bucket.toFixed(3)}, {z.lng_bucket.toFixed(3)}
                  </span>
                </span>
                <span className="font-bold">{z.order_count} অর্ডার · ৳{Math.round(Number(z.total_value || 0))}</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-orange-400 to-red-500 transition-all group-hover:opacity-80"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </a>
          );
        })}
      </CardContent>
    </Card>
  );
}
