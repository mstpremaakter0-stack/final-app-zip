import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Trophy, Sparkles, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

function useHeadMeta(title: string, description: string, canonical: string) {
  useEffect(() => {
    document.title = title;
    const setMeta = (selector: string, attr: string, value: string, create: () => HTMLElement) => {
      let el = document.head.querySelector(selector) as HTMLElement | null;
      if (!el) { el = create(); document.head.appendChild(el); }
      el.setAttribute(attr, value);
    };
    setMeta('meta[name="description"]', 'content', description, () => {
      const m = document.createElement('meta'); m.setAttribute('name', 'description'); return m;
    });
    setMeta('link[rel="canonical"]', 'href', canonical, () => {
      const l = document.createElement('link'); l.setAttribute('rel', 'canonical'); return l;
    });
    setMeta('meta[property="og:title"]', 'content', title, () => {
      const m = document.createElement('meta'); m.setAttribute('property', 'og:title'); return m;
    });
    setMeta('meta[property="og:description"]', 'content', description, () => {
      const m = document.createElement('meta'); m.setAttribute('property', 'og:description'); return m;
    });
    setMeta('meta[property="og:url"]', 'content', canonical, () => {
      const m = document.createElement('meta'); m.setAttribute('property', 'og:url'); return m;
    });
  }, [title, description, canonical]);
}

type WinnerRow = {
  id: string;
  prize_label: string;
  prize_type: string;
  created_at: string;
  restaurant_name: string;
  restaurant_slug: string;
  table_number: number | null;
};

const timeAgo = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'এখনই';
  if (m < 60) return `${m} min আগে`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ঘন্টা আগে`;
  return `${Math.floor(h / 24)} দিন আগে`;
};

const prizeEmoji = (t: string) =>
  t === 'discount_percent' ? '🏷️' : t === 'discount_amount' ? '💰' : t === 'free_item' ? '🍰' : '🎁';

const PublicWinners = () => {
  const navigate = useNavigate();
  useHeadMeta(
    'Recent Winners — Flavor',
    'Live feed of Flavor spin-the-wheel prize winners across partner restaurants.',
    'https://table-tray-joy.lovable.app/winners',
  );

  // Phase 1b: 15s polling already in place — realtime channel removed
  const { data: winners = [] } = useQuery({
    queryKey: ['public-winners-feed'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('public_winners_feed' as never)
        .select('id, prize_label, prize_type, created_at, restaurant_name, restaurant_slug, table_number')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data || []) as WinnerRow[];
    },
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-primary/5">
      <div className="max-w-2xl mx-auto px-4 py-6">
        <button onClick={() => navigate(-1)} className="mb-4 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 bg-primary/10 px-4 py-2 rounded-full mb-3">
            <Sparkles className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-primary uppercase tracking-wide">Live Winners</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-extrabold mb-2">🏆 Recent Winners</h1>
          <p className="text-muted-foreground text-sm">গত ৭ দিনের জিতে যাওয়া customer-দের list। Identity 100% private।</p>
        </div>

        {winners.length === 0 ? (
          <div className="text-center py-16">
            <Trophy className="w-12 h-12 text-muted-foreground/40 mx-auto mb-3" />
            <p className="text-muted-foreground">এখনো কেউ জিতেনি — আপনিই প্রথম হতে পারেন!</p>
          </div>
        ) : (
          <div className="space-y-2">
            {winners.map((w, i) => (
              <div
                key={w.id}
                className="flex items-center gap-3 bg-card rounded-2xl p-4 border border-border hover:border-primary/30 transition"
              >
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center text-2xl shrink-0">
                  {prizeEmoji(w.prize_type)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm truncate">
                    🎉 কেউ জিতেছেন <span className="text-primary">{w.prize_label}</span>
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    📍 {w.restaurant_name}
                    {w.table_number ? ` · টেবিল ${w.table_number}` : ''}
                    {' · '}{timeAgo(w.created_at)}
                  </p>
                </div>
                {i < 3 && (
                  <span className="text-[10px] font-bold bg-primary/10 text-primary px-2 py-1 rounded-full shrink-0">
                    NEW
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        <p className="text-center text-xs text-muted-foreground mt-8">
          🔒 সব customer এর identity hide। শুধু prize আর restaurant দেখানো হয়।
        </p>
      </div>
    </div>
  );
};

export default PublicWinners;
