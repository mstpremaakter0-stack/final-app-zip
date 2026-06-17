import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

/**
 * Red marquee bar shown across all admin pages when any credit-mode restaurant
 * has balance <= 0 (positive credit depleted — needs recharge).
 * 60s polling — credit exhaustion is rare but must be caught quickly.
 */
export const CreditExhaustedTicker = () => {
  const navigate = useNavigate();

  const { data: exhausted = [] } = useQuery({
    queryKey: ['admin-exhausted-credits'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('restaurant_credits')
        .select('restaurant_id, balance, negative_limit, restaurants!inner(id, name, billing_mode)');
      if (error) throw error;
      return (data || [])
        .filter((r: any) => (r.restaurants?.billing_mode ?? 'subscription') === 'credit')
        .filter((r: any) => Number(r.balance) <= 0)   // show when credit hits zero or below
        .map((r: any) => ({
          id: r.restaurants.id as string,
          name: r.restaurants.name as string,
          balance: Number(r.balance),
        }));
    },
    refetchInterval: 60_000 + Math.floor(Math.random() * 5_000),
    refetchIntervalInBackground: false,
  });

  if (exhausted.length === 0) return null;

  return (
    <div className="sticky top-0 z-50 bg-destructive text-destructive-foreground border-b-2 border-destructive-foreground/20 overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2">
        <AlertTriangle className="w-4 h-4 shrink-0 animate-pulse" />
        <div className="flex-1 overflow-hidden whitespace-nowrap">
          <div className="inline-block animate-ticker-fast">
            {[...exhausted, ...exhausted].map((r, i) => (
              <button
                key={`${r.id}-${i}`}
                onClick={() => navigate(`/admin-portal-x7k9/restaurants/${r.id}`)}
                className="inline-flex items-center gap-1.5 mr-8 text-sm font-bold hover:underline"
              >
                🚨 ক্রেডিট শেষ: {r.name}
                {r.balance < 0
                  ? <span className="text-xs opacity-80">(ঋণ: ৳{Math.abs(r.balance).toFixed(0)})</span>
                  : <span className="text-xs opacity-80">(ব্যালেন্স ০)</span>
                }
                — এখনই Recharge করুন
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
