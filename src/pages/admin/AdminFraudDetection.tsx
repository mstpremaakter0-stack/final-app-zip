import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { AlertTriangle, Phone, ShieldAlert } from 'lucide-react';

interface Row {
  customer_phone: string;
  restaurant_id: string;
  restaurant_name?: string;
  cancelled_count: number;
  pending_24h: number;
  total_count: number;
  last_order_at: string;
  risk_level: 'low' | 'medium' | 'high';
  reason: string;
}

export default function AdminFraudDetection() {
  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-suspicious-orders'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('suspicious_online_orders')
        .select('*, restaurants(name)')
        .order('last_order_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data || []).map((r: any) => ({
        ...r,
        restaurant_name: r.restaurants?.name,
      })) as Row[];
    },
  });

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <ShieldAlert className="h-6 w-6 text-orange-600" />
        <div>
          <h1 className="text-xl font-bold">Fraud Detection — সন্দেহজনক কাস্টমার</h1>
          <p className="text-xs text-muted-foreground">
            গত ৩০ দিনে যেসব phone থেকে বেশি cancel বা pending order এসেছে (সব restaurant)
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
              <p className="text-sm text-muted-foreground">কোনো সন্দেহজনক কাস্টমার নেই</p>
            </div>
          ) : (
            <div className="space-y-2">
              {data.map((r) => (
                <div
                  key={`${r.restaurant_id}-${r.customer_phone}`}
                  className={`flex items-center gap-3 p-3 rounded-xl border ${
                    r.risk_level === 'high'
                      ? 'bg-red-50 border-red-200'
                      : r.risk_level === 'medium'
                      ? 'bg-yellow-50 border-yellow-200'
                      : 'bg-card border-border'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                      r.risk_level === 'high'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-yellow-100 text-yellow-700'
                    }`}
                  >
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Phone className="h-3 w-3 text-muted-foreground" />
                      <p className="text-sm font-semibold">{r.customer_phone}</p>
                      <span
                        className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${
                          r.risk_level === 'high'
                            ? 'bg-red-200 text-red-800'
                            : 'bg-yellow-200 text-yellow-800'
                        }`}
                      >
                        {r.risk_level === 'high' ? 'High Risk' : 'Medium'}
                      </span>
                      {r.restaurant_name && (
                        <span className="text-[10px] text-muted-foreground">· {r.restaurant_name}</span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{r.reason}</p>
                    <p className="text-[11px] text-muted-foreground">
                      Cancel: {r.cancelled_count} · Pending(২৪h): {r.pending_24h} · Total: {r.total_count}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
