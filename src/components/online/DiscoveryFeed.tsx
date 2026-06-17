import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Flame, Gift, Sparkles, Star } from 'lucide-react';

interface TrendingItem {
  menu_item_id: string; item_name: string; restaurant_id: string; restaurant_name: string;
  slug: string; price: number; image: string | null; order_count: number;
}

function Rail({
  title, icon, items, emptyHint,
}: { title: string; icon: React.ReactNode; items: Array<any>; emptyHint?: string; }) {
  if (!items || items.length === 0) {
    if (!emptyHint) return null;
    return (
      <section className="px-4">
        <h3 className="flex items-center gap-1.5 text-sm font-bold mb-2">{icon}{title}</h3>
        <p className="text-xs text-zinc-400">{emptyHint}</p>
      </section>
    );
  }
  return (
    <section className="space-y-2">
      <h3 className="px-4 flex items-center gap-1.5 text-sm font-bold">{icon}{title}</h3>
      <div className="flex gap-3 overflow-x-auto pb-1 px-4 snap-x">
        {items.map((it) => (
          <Link
            key={it.key}
            to={it.to}
            className="snap-start shrink-0 w-40 bg-white rounded-2xl border border-zinc-100 overflow-hidden hover:border-[#D6246E] transition"
          >
            {it.image ? (
              <img src={it.image} alt={it.title} className="w-full h-24 object-cover" loading="lazy" />
            ) : (
              <div className="w-full h-24 bg-gradient-to-br from-pink-50 to-orange-50" />
            )}
            <div className="p-2">
              <p className="text-xs font-semibold truncate">{it.title}</p>
              <p className="text-[10px] text-zinc-500 truncate">{it.subtitle}</p>
              {it.badge && (
                <span className="inline-block mt-1 text-[9px] bg-[#FFF1F6] text-[#D6246E] px-1.5 rounded">{it.badge}</span>
              )}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function DiscoveryFeed({
  customerLat, customerLng,
}: { customerLat?: number; customerLng?: number; }) {
  // Trending now
  const { data: trending = [] } = useQuery({
    queryKey: ['trending-items'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('trending_items', { _limit: 10 });
      if (error) return [];
      return (data || []) as TrendingItem[];
    },
  });

  // New arrivals: items created last 14 days
  const { data: newItems = [] } = useQuery({
    queryKey: ['new-arrivals'],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
      const { data, error } = await supabase
        .from('menu_items')
        .select('id, name, price, online_price, image, online_image, restaurant_id, created_at, restaurants(name, slug)')
        .eq('is_available', true)
        .eq('is_online_enabled', true)
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(12);
      if (error) return [];
      return (data || []) as any[];
    },
  });

  // Best offers: restaurants with low min-order OR with active flash sales
  const { data: offers = [] } = useQuery({
    queryKey: ['best-offers'],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('restaurants')
        .select('id, name, slug, logo_url, banner_url, online_enabled')
        .eq('online_enabled', true)
        .order('tier_updated_at', { ascending: false })
        .limit(10);
      if (error) return [];
      return (data || []) as any[];
    },
  });

  // Recommended: most-ordered items overall (fallback when no personal history)
  const { data: recommended = [] } = useQuery({
    queryKey: ['recommended-feed'],
    staleTime: 10 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('menu_items')
        .select('id, name, price, online_price, image, online_image, order_count_30d, restaurants(name, slug)')
        .eq('is_available', true)
        .eq('is_online_enabled', true)
        .order('order_count_30d', { ascending: false })
        .limit(10);
      if (error) return [];
      return (data || []) as any[];
    },
  });

  const trendingCards = trending.map((t) => ({
    key: t.menu_item_id,
    to: `/order/r/${t.slug}?item=${t.menu_item_id}`,
    title: t.item_name,
    subtitle: `${t.restaurant_name} · ৳${t.price}`,
    image: t.image,
    badge: `🔥 ${t.order_count} orders`,
  }));

  const newCards = newItems.map((m: any) => ({
    key: m.id,
    to: `/order/r/${m.restaurants?.slug || ''}?item=${m.id}`,
    title: m.name,
    subtitle: `${m.restaurants?.name || ''} · ৳${m.online_price ?? m.price}`,
    image: m.online_image || m.image,
    badge: 'NEW',
  }));

  const offerCards = offers.map((r: any) => ({
    key: r.id,
    to: `/order/r/${r.slug}`,
    title: r.name,
    subtitle: 'View deals',
    image: r.banner_url || r.logo_url,
    badge: '🎁 Offers',
  }));

  const recCards = recommended.map((m: any) => ({
    key: m.id,
    to: `/order/r/${m.restaurants?.slug || ''}?item=${m.id}`,
    title: m.name,
    subtitle: `${m.restaurants?.name || ''} · ৳${m.online_price ?? m.price}`,
    image: m.online_image || m.image,
    badge: `⭐ ${m.order_count_30d || 0}`,
  }));

  return (
    <div className="space-y-5">
      <Rail title="Recommended for You" icon={<Star className="w-4 h-4 text-amber-500" />} items={recCards} />
      <Rail title="Trending Now" icon={<Flame className="w-4 h-4 text-orange-500" />} items={trendingCards} />
      <Rail title="Best Offers" icon={<Gift className="w-4 h-4 text-fuchsia-500" />} items={offerCards} />
      <Rail title="New Arrivals" icon={<Sparkles className="w-4 h-4 text-[#D6246E]" />} items={newCards} emptyHint="শীঘ্রই নতুন রেস্টুরেন্ট আসছে।" />
    </div>
  );
}
