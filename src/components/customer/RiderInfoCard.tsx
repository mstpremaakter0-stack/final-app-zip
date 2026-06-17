import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Phone, Star, Bike } from 'lucide-react';

type RiderInfo = {
  rider_id: string;
  name: string;
  phone: string;
  vehicle_type: string | null;
  vehicle_no: string | null;
  rating: number | null;
  total_deliveries: number | null;
};

export default function RiderInfoCard({ orderCode }: { orderCode: string }) {
  const { data } = useQuery({
    queryKey: ['order-rider-info', orderCode],
    enabled: !!orderCode,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_order_rider_public_info', {
        p_order_code: orderCode,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return (row || null) as RiderInfo | null;
    },
  });

  if (!data) return null;

  const initials = (data.name || '?')
    .split(' ')
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold truncate">{data.name}</p>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-0.5">
                <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                {Number(data.rating || 5).toFixed(1)}
              </span>
              <span>·</span>
              <span>{data.total_deliveries || 0} ডেলিভারি</span>
              {(data.vehicle_type || data.vehicle_no) && (
                <>
                  <span>·</span>
                  <span className="flex items-center gap-0.5">
                    <Bike className="h-3 w-3" />
                    {data.vehicle_no || data.vehicle_type}
                  </span>
                </>
              )}
            </div>
          </div>
          <Button asChild size="sm" className="gap-1">
            <a href={`tel:${data.phone}`} aria-label="Call rider">
              <Phone className="h-4 w-4" /> কল
            </a>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
