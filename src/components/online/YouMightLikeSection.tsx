import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Sparkles, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { SmartImage } from '@/components/SmartImage';
import { useTrackCustomerEvent } from '@/hooks/useTrackCustomerEvent';

interface Props {
  customerPhone?: string | null;
  limit?: number;
}

type Rec = {
  menu_item_id: string;
  item_name: string;
  restaurant_id: string;
  restaurant_name: string;
  slug: string;
  price: number;
  image: string | null;
  reason: string;
  score: number;
};

/** "People like you also ordered" — collaborative filtering driven */
export default function YouMightLikeSection({ customerPhone, limit = 8 }: Props) {
  const track = useTrackCustomerEvent();

  const { data, isLoading } = useQuery({
    queryKey: ['personalized-recs', customerPhone, limit],
    queryFn: async (): Promise<Rec[]> => {
      if (!customerPhone) return [];
      const { data, error } = await supabase.rpc('get_personalized_recommendations', {
        _customer_phone: customerPhone,
        _limit: limit,
      });
      if (error) throw error;
      return (data as any[]) || [];
    },
    enabled: !!customerPhone,
    staleTime: 5 * 60 * 1000,
  });

  if (!customerPhone || isLoading || !data || data.length === 0) return null;

  return (
    <section className="mt-6">
      <div className="flex items-center gap-2 mb-3 px-1">
        <Users className="w-4 h-4 text-primary" />
        <h3 className="font-bold text-base">আপনার মতো গ্রাহকরা এগুলোও অর্ডার করেছেন</h3>
        <Sparkles className="w-3.5 h-3.5 text-amber-500 ml-auto" />
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 -mx-4 px-4 snap-x snap-mandatory">
        {data.map((rec) => (
          <Link
            key={rec.menu_item_id}
            to={`/order/r/${rec.slug}?item=${rec.menu_item_id}`}
            onClick={() =>
              track({
                event_type: 'click',
                menu_item_id: rec.menu_item_id,
                restaurant_id: rec.restaurant_id,
                metadata: { source: 'you_might_like', reason: rec.reason },
              })
            }
            className="snap-start shrink-0 w-40"
          >
            <Card className="overflow-hidden border-border hover:border-primary transition-colors">
              <div className="aspect-square bg-muted">
                {rec.image ? (
                  <SmartImage src={rec.image} alt={rec.item_name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-muted-foreground text-3xl">🍽️</div>
                )}
              </div>
              <div className="p-2">
                <div className="text-xs font-semibold line-clamp-1">{rec.item_name}</div>
                <div className="text-[10px] text-muted-foreground line-clamp-1">{rec.restaurant_name}</div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-xs font-bold text-primary">৳{Math.round(rec.price)}</span>
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">{rec.reason}</span>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
