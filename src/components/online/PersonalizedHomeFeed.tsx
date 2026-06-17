import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Clock } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { SmartImage } from '@/components/SmartImage';
import { useTrackCustomerEvent } from '@/hooks/useTrackCustomerEvent';

interface Props {
  customerPhone?: string | null;
  limit?: number;
}

type FeedItem = {
  menu_item_id: string;
  item_name: string;
  restaurant_id: string;
  restaurant_name: string;
  price: number;
  image: string | null;
  reason: string;
  badge: string;
};

function getMealPeriod() {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return { label: '☕ সকালের নাস্তা', sub: 'Breakfast' };
  if (h >= 11 && h < 16) return { label: '🍛 দুপুরের খাবার', sub: 'Lunch' };
  if (h >= 16 && h < 19) return { label: '🍿 বিকেলের snacks', sub: 'Snacks' };
  return { label: '🍔 রাতের খাবার', sub: 'Dinner' };
}

/** Time-aware homepage feed (breakfast/lunch/snacks/dinner) */
export default function PersonalizedHomeFeed({ customerPhone, limit = 12 }: Props) {
  const period = getMealPeriod();
  const track = useTrackCustomerEvent();

  const { data, isLoading } = useQuery({
    queryKey: ['homepage-feed', customerPhone, limit, period.sub],
    queryFn: async (): Promise<FeedItem[]> => {
      if (!customerPhone) return [];
      const { data, error } = await supabase.rpc('get_homepage_for_customer', {
        _customer_phone: customerPhone,
        _limit: limit,
      });
      if (error) throw error;
      return (data as any[]) || [];
    },
    enabled: !!customerPhone,
    staleTime: 3 * 60 * 1000,
  });

  if (!customerPhone || isLoading || !data || data.length === 0) return null;

  return (
    <section className="mt-6">
      <div className="flex items-center gap-2 mb-3 px-1">
        <Clock className="w-4 h-4 text-primary" />
        <div>
          <h3 className="font-bold text-base leading-tight">{period.label}</h3>
          <p className="text-[10px] text-muted-foreground">আপনার জন্য বাছাই — {period.sub}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {data.map((it) => (
          <Link
            key={it.menu_item_id}
            to={`/online/r/${it.restaurant_id}`}
            onClick={() =>
              track({
                event_type: 'click',
                menu_item_id: it.menu_item_id,
                restaurant_id: it.restaurant_id,
                metadata: { source: 'home_feed', period: period.sub, reason: it.reason },
              })
            }
          >
            <Card className="overflow-hidden border-border hover:border-primary transition-colors">
              <div className="relative aspect-[4/3] bg-muted">
                {it.image ? (
                  <SmartImage src={it.image} alt={it.item_name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground text-3xl">🍽️</div>
                )}
                {it.badge && (
                  <span className="absolute top-2 left-2 text-[9px] font-bold px-1.5 py-0.5 rounded bg-primary text-primary-foreground">
                    {it.badge}
                  </span>
                )}
              </div>
              <div className="p-2">
                <div className="text-xs font-semibold line-clamp-1">{it.item_name}</div>
                <div className="text-[10px] text-muted-foreground line-clamp-1">{it.restaurant_name}</div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-xs font-bold text-primary">৳{Math.round(it.price)}</span>
                  <span className="text-[9px] text-muted-foreground line-clamp-1">{it.reason}</span>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
