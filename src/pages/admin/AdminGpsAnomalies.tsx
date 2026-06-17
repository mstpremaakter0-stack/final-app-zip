import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertTriangle, MapPin, Gauge, Check } from 'lucide-react';
import { toast } from 'sonner';

interface Row {
  id: string;
  rider_id: string;
  prev_lat: number | null;
  prev_lng: number | null;
  new_lat: number;
  new_lng: number;
  distance_m: number;
  seconds_gap: number;
  speed_kmh: number;
  anomaly_type: string;
  reviewed: boolean;
  created_at: string;
  riders?: { name: string; phone: string } | null;
}

export default function AdminGpsAnomalies() {
  const qc = useQueryClient();

  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-gps-anomalies'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('rider_gps_anomalies')
        .select('*, riders(name, phone)')
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data || []) as Row[];
    },
  });

  const review = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from('rider_gps_anomalies')
        .update({ reviewed: true, reviewed_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Reviewed');
      qc.invalidateQueries({ queryKey: ['admin-gps-anomalies'] });
    },
  });

  const unreviewed = data.filter((r) => !r.reviewed);

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <Gauge className="h-6 w-6 text-orange-600" />
        <div>
          <h1 className="text-xl font-bold">GPS Anomaly Detection</h1>
          <p className="text-xs text-muted-foreground">
            Rider যেসব location update-এ impossible speed (&gt;120 km/h) detect হয়েছে — fake GPS / spoofing সন্দেহ
          </p>
        </div>
      </div>

      <Card className="rounded-2xl border-orange-200 bg-orange-50/40">
        <CardContent className="p-4">
          {isLoading ? (
            <p className="text-sm text-muted-foreground text-center py-8">লোড হচ্ছে...</p>
          ) : data.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-3xl mb-2">✓</p>
              <p className="text-sm text-muted-foreground">কোনো GPS anomaly নেই</p>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-muted-foreground mb-2">
                Unreviewed: {unreviewed.length} / Total: {data.length}
              </p>
              {data.map((r) => (
                <div
                  key={r.id}
                  className={`flex items-center gap-3 p-3 rounded-xl border ${
                    r.reviewed ? 'bg-card border-border opacity-60' : 'bg-red-50 border-red-200'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-red-100 text-red-700">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold">{r.riders?.name || 'Unknown'}</p>
                      <span className="text-[10px] text-muted-foreground">{r.riders?.phone}</span>
                      <span className="text-[10px] font-bold rounded-full px-2 py-0.5 bg-red-200 text-red-800">
                        {r.speed_kmh.toFixed(0)} km/h
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {r.distance_m.toFixed(0)}m in {r.seconds_gap}s · {new Date(r.created_at).toLocaleString('bn-BD')}
                    </p>
                    <a
                      href={`https://www.google.com/maps/dir/${r.prev_lat},${r.prev_lng}/${r.new_lat},${r.new_lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[10px] text-blue-600 underline"
                    >
                      Map-এ দেখুন →
                    </a>
                  </div>
                  {!r.reviewed && (
                    <Button size="sm" variant="outline" onClick={() => review.mutate(r.id)} disabled={review.isPending}>
                      <Check className="h-3 w-3 mr-1" /> Reviewed
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
