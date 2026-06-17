import { useMemo, useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Star, MessageSquare, AlertTriangle, TrendingUp, Search, Mail, Check, Sparkles, Gift, Clock } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useRestaurantReviewRewards, useRedeemReward } from '@/hooks/useReviewRewards';

interface ReviewRow {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  order_id: string;
  device_id: string;
  sentiment: string | null;
  ai_summary: string | null;
  owner_seen: boolean;
  orders: { table_number: number; customer_name: string } | null;
}

const Stars = ({ value, size = 14 }: { value: number; size?: number }) => (
  <div className="flex items-center gap-0.5">
    {[1, 2, 3, 4, 5].map((n) => (
      <Star
        key={n}
        className={n <= value ? 'text-yellow-500 fill-yellow-500' : 'text-muted-foreground/30'}
        style={{ width: size, height: size }}
      />
    ))}
  </div>
);

const SentimentBadge = ({ sentiment }: { sentiment: string | null }) => {
  const { t } = useTranslation();
  if (!sentiment) return null;
  const map: Record<string, { label: string; cls: string; emoji: string }> = {
    positive: { label: t('ownerReviews.sentPositive'), cls: 'bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/30', emoji: '😊' },
    negative: { label: t('ownerReviews.sentNegative'), cls: 'bg-destructive/10 text-destructive border-destructive/30', emoji: '😟' },
    neutral: { label: t('ownerReviews.sentNeutral'), cls: 'bg-muted text-muted-foreground border-border', emoji: '😐' },
  };
  const m = map[sentiment] || map.neutral;
  return (
    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${m.cls} flex items-center gap-1`}>
      <span>{m.emoji}</span> {m.label}
    </span>
  );
};

type SentimentFilter = 'all' | 'positive' | 'negative' | 'neutral';
type DateRange = 'all' | 'today' | 'week' | 'month';
type RatingFilter = 'all' | '5' | '4' | '3' | '2' | '1';

const dateMatches = (createdAt: string, range: DateRange) => {
  if (range === 'all') return true;
  const d = new Date(createdAt);
  const now = new Date();
  if (range === 'today') return d.toDateString() === now.toDateString();
  const ms = now.getTime() - d.getTime();
  if (range === 'week') return ms <= 7 * 24 * 3600 * 1000;
  if (range === 'month') return ms <= 30 * 24 * 3600 * 1000;
  return true;
};

const OwnerReviews = () => {
  const { t, i18n } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const qc = useQueryClient();
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>('all');
  const [sentimentFilter, setSentimentFilter] = useState<SentimentFilter>('all');
  const [dateRange, setDateRange] = useState<DateRange>('all');
  const [search, setSearch] = useState('');
  const [alertEmail, setAlertEmail] = useState('');
  const [reviewRewardsEnabled, setReviewRewardsEnabled] = useState(true);
  const badReviewThreshold = Math.max(1, Math.min(4, Number((restaurant as { google_review_threshold?: number | null } | null)?.google_review_threshold ?? 5) - 1));
  const { data: rewardsData } = useRestaurantReviewRewards(restaurant?.id);
  const redeemMut = useRedeemReward(restaurant?.id);

  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-GB';

  const { data: reviews = [], isLoading } = useQuery({
    queryKey: ['owner-reviews', restaurant?.id],
    enabled: !!restaurant,
    queryFn: async () => {
      const { data } = await supabase
        .from('customer_reviews')
        .select('id, rating, comment, created_at, order_id, device_id, sentiment, ai_summary, owner_seen, orders(table_number, customer_name)')
        .eq('restaurant_id', restaurant!.id)
        .order('created_at', { ascending: false })
        .limit(200);
      return (data || []) as unknown as ReviewRow[];
    },
    staleTime: 2 * 60 * 1000,
  });

  useEffect(() => {
    if (!restaurant) return;
    setReviewRewardsEnabled((restaurant as any).review_rewards_enabled ?? true);
    // alert_email is server-protected — fetch via RPC.
    (async () => {
      const { data } = await (supabase as any).rpc('get_my_restaurant_alerts', { _restaurant_id: restaurant.id });
      const row = Array.isArray(data) ? data[0] : data;
      setAlertEmail((row?.alert_email as string | null) || '');
    })();
  }, [restaurant?.id]);

  const saveAlertEmail = useMutation({
    mutationFn: async () => {
      if (!restaurant) throw new Error('no_restaurant');
      const { error } = await supabase
        .from('restaurants')
        .update({ alert_email: alertEmail.trim() || null } as never)
        .eq('id', restaurant.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: t('ownerReviews.alertSaved') });
      qc.invalidateQueries({ queryKey: ['owner-restaurant'] });
    },
    onError: (e: Error) => toast({ title: t('ownerReviews.saveFailed'), description: e.message, variant: 'destructive' }),
  });

  const saveReviewRewardsEnabled = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (!restaurant) throw new Error('no_restaurant');
      const { error } = await supabase
        .from('restaurants')
        .update({ review_rewards_enabled: enabled } as never)
        .eq('id', restaurant.id);
      if (error) throw error;
    },
    onSuccess: (_data, enabled) => {
      toast({ title: enabled ? '✅ Review Rewards চালু হয়েছে' : '⚠️ Review Rewards বন্ধ হয়েছে' });
      qc.invalidateQueries({ queryKey: ['owner-restaurant'] });
    },
    onError: (e: Error) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  const markSeen = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('mark_review_seen', { _review_id: id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['owner-reviews', restaurant?.id] }),
  });

  const markAllSeen = useMutation({
    mutationFn: async () => {
      if (!restaurant) return;
      const { error } = await supabase
        .from('customer_reviews')
        .update({ owner_seen: true })
        .eq('restaurant_id', restaurant.id)
        .lt('rating', Number((restaurant as { google_review_threshold?: number | null } | null)?.google_review_threshold ?? 5))
        .eq('owner_seen', false);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: t('ownerReviews.lowReviewsSeen') });
      qc.invalidateQueries({ queryKey: ['owner-reviews', restaurant?.id] });
    },
  });

  const filtered = useMemo(() => {
    return reviews.filter((r) => {
      if (ratingFilter !== 'all' && r.rating !== Number(ratingFilter)) return false;
      if (sentimentFilter !== 'all' && (r.sentiment || 'neutral') !== sentimentFilter) return false;
      if (!dateMatches(r.created_at, dateRange)) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${r.comment || ''} ${r.ai_summary || ''} ${r.orders?.customer_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reviews, ratingFilter, sentimentFilter, dateRange, search]);

  const stats = useMemo(() => {
    if (!reviews.length) return { avg: 0, total: 0, lowCount: 0, lowUnseen: 0, dist: [0, 0, 0, 0, 0] };
    const total = reviews.length;
    const sum = reviews.reduce((s, r) => s + r.rating, 0);
    const dist = [0, 0, 0, 0, 0];
    reviews.forEach((r) => { if (r.rating >= 1 && r.rating <= 5) dist[r.rating - 1]++; });
    const low = reviews.filter((r) => r.rating < Number((restaurant as { google_review_threshold?: number | null } | null)?.google_review_threshold ?? 5));
    return { avg: sum / total, total, lowCount: low.length, lowUnseen: low.filter((r) => !r.owner_seen).length, dist };
  }, [reviews, restaurant]);

  if (!restaurant) return <div className="p-6">{t('ownerReviews.noRestaurant')}</div>;

  return (
    <div className="p-4 md:p-6 max-w-5xl">
      <div className="mb-6">
        <h2 className="text-2xl font-extrabold flex items-center gap-2">
          <MessageSquare className="w-6 h-6 text-primary" /> {t('ownerReviews.title')}
        </h2>
        <p className="text-sm text-muted-foreground">{t('ownerReviews.subtitle')}</p>
      </div>

      <Card className={`p-4 mb-4 border-2 ${reviewRewardsEnabled ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-rose-400/30 bg-rose-500/5'}`}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Gift className={`w-5 h-5 shrink-0 mt-0.5 ${reviewRewardsEnabled ? 'text-emerald-600' : 'text-rose-500'}`} />
            <div>
              <h3 className="font-bold text-sm">
                {reviewRewardsEnabled ? '✅ Review Rewards চালু আছে' : '⚠️ Review Rewards বন্ধ আছে'}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {reviewRewardsEnabled
                  ? 'Customer review দিলে automatically discount coupon পাবে'
                  : 'Off আছে — review করলে কোনো coupon issue হবে না'}
              </p>
            </div>
          </div>
          <Switch
            checked={reviewRewardsEnabled}
            onCheckedChange={(v) => {
              setReviewRewardsEnabled(v);
              saveReviewRewardsEnabled.mutate(v);
            }}
          />
        </div>
      </Card>

      {stats.lowUnseen > 0 && (
        <Card className="p-4 mb-4 border-destructive bg-destructive/5 animate-in fade-in">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-destructive shrink-0 mt-0.5" />
              <div>
                <h3 className="font-bold text-destructive">{t('ownerReviews.newBadReview', { count: stats.lowUnseen })}</h3>
                <p className="text-sm text-muted-foreground mt-0.5">
                  {t('ownerReviews.thresholdNote', { threshold: badReviewThreshold })}
                </p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={() => markAllSeen.mutate()} disabled={markAllSeen.isPending}>
              <Check className="w-3 h-3 mr-1" /> {t('ownerReviews.allSeen')}
            </Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
            <p className="text-xs text-muted-foreground">{t('ownerReviews.averageRating')}</p>
          </div>
          <p className="text-3xl font-extrabold">{stats.avg.toFixed(1)}</p>
          <Stars value={Math.round(stats.avg)} />
        </Card>
        <Card className="p-4">
          <TrendingUp className="w-5 h-5 text-primary mb-1" />
          <p className="text-xs text-muted-foreground">{t('ownerReviews.totalReviews')}</p>
          <p className="text-3xl font-extrabold">{stats.total}</p>
        </Card>
        <Card className={`p-4 ${stats.lowCount > 0 ? 'border-destructive' : ''}`}>
          <AlertTriangle className={`w-5 h-5 mb-1 ${stats.lowCount > 0 ? 'text-destructive' : 'text-muted-foreground'}`} />
          <p className="text-xs text-muted-foreground">{t('ownerReviews.badReviews', { threshold: badReviewThreshold })}</p>
          <p className={`text-3xl font-extrabold ${stats.lowCount > 0 ? 'text-destructive' : ''}`}>{stats.lowCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground mb-2">{t('ownerReviews.distribution')}</p>
          <div className="space-y-1">
            {[5, 4, 3, 2, 1].map((n) => {
              const count = stats.dist[n - 1];
              const pct = stats.total ? (count / stats.total) * 100 : 0;
              return (
                <div key={n} className="flex items-center gap-1.5 text-[10px]">
                  <span className="w-3">{n}★</span>
                  <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                    <div className="h-full bg-yellow-500" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-5 text-right text-muted-foreground">{count}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card className="p-4 mb-4">
        <div className="flex items-center gap-2 mb-2">
          <Mail className="w-4 h-4 text-primary" />
          <h3 className="font-bold text-sm">{t('ownerReviews.alertEmail')}</h3>
        </div>
        <p className="text-xs text-muted-foreground mb-3">
          {t('ownerReviews.alertEmailHint')}
        </p>
        <div className="flex gap-2">
          <Input
            type="email"
            placeholder="your-email@example.com"
            value={alertEmail}
            onChange={(e) => setAlertEmail(e.target.value)}
            className="flex-1"
          />
          <Button onClick={() => saveAlertEmail.mutate()} disabled={saveAlertEmail.isPending}>
            {t('ownerReviews.save')}
          </Button>
        </div>
      </Card>

      <Card className="p-4 mb-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="text-xs font-semibold text-muted-foreground mb-1 block">{t('ownerReviews.filterRating')}</label>
            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value as RatingFilter)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
            >
              <option value="all">{t('ownerReviews.allRatings')}</option>
              <option value="5">5 ★</option>
              <option value="4">4 ★</option>
              <option value="3">3 ★</option>
              <option value="2">2 ★</option>
              <option value="1">1 ★</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground mb-1 block">{t('ownerReviews.filterSentiment')}</label>
            <select
              value={sentimentFilter}
              onChange={(e) => setSentimentFilter(e.target.value as SentimentFilter)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
            >
              <option value="all">{t('ownerReviews.allSentiments')}</option>
              <option value="positive">{t('ownerReviews.positive')}</option>
              <option value="neutral">{t('ownerReviews.neutral')}</option>
              <option value="negative">{t('ownerReviews.negative')}</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground mb-1 block">{t('ownerReviews.filterDate')}</label>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRange)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm"
            >
              <option value="all">{t('ownerReviews.allTime')}</option>
              <option value="today">{t('ownerReviews.today')}</option>
              <option value="week">{t('ownerReviews.lastWeek')}</option>
              <option value="month">{t('ownerReviews.lastMonth')}</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground mb-1 block">{t('ownerReviews.search')}</label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('ownerReviews.searchPlaceholder')}
                className="pl-8"
              />
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="font-bold mb-3">
          {t('ownerReviews.reviewsCount')} ({filtered.length}{filtered.length !== reviews.length ? ` ${t('ownerReviews.ofTotal')} ${reviews.length}` : ''})
        </h3>
        {isLoading ? (
          <p className="text-sm text-muted-foreground text-center py-8">{t('ownerReviews.loading')}</p>
        ) : filtered.length === 0 ? (
          <div className="text-center py-12">
            <MessageSquare className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">{t('ownerReviews.noReviewsMatch')}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((r) => (
              <div
                key={r.id}
                className={`rounded-lg p-3 border ${
                    r.rating <= badReviewThreshold && !r.owner_seen
                    ? 'border-destructive/40 bg-destructive/5'
                    : 'border-border bg-card'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1.5 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Stars value={r.rating} />
                    <SentimentBadge sentiment={r.sentiment} />
                    {r.rating <= badReviewThreshold && !r.owner_seen && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-destructive text-destructive-foreground">
                        {t('ownerReviews.newBadge')}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-foreground">
                    {t('ownerReviews.tableLabel')} {r.orders?.table_number ?? '—'} ·{' '}
                    {new Date(r.created_at).toLocaleString(locale, {
                      day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
                    })}
                  </span>
                </div>
                {r.comment ? (
                  <p className="text-sm text-foreground/90 mb-1">"{r.comment}"</p>
                ) : (
                  <p className="text-xs text-muted-foreground italic mb-1">{t('ownerReviews.noComment')}</p>
                )}
                {r.ai_summary && (
                  <div className="flex items-start gap-1.5 mt-1 text-xs text-muted-foreground">
                    <Sparkles className="w-3 h-3 mt-0.5 shrink-0 text-primary" />
                    <span><b>{t('ownerReviews.ai')}:</b> {r.ai_summary}</span>
                  </div>
                )}
                {(() => {
                  const reward = rewardsData?.byReview.get(r.id);
                  if (!reward) return null;
                  const expired = new Date(reward.expires_at) < new Date();
                  const days = Math.max(0, Math.ceil((new Date(reward.expires_at).getTime() - Date.now()) / 86400000));
                  return (
                    <div className="mt-2 flex flex-wrap items-center gap-2 p-2 rounded-lg bg-muted/40 border border-border">
                      <Gift className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="font-mono text-xs font-bold tracking-wider">{reward.code}</span>
                      <span className="text-[10px] font-bold text-primary">{Number(reward.discount_percent)}% off</span>
                      <span className="text-[10px] text-muted-foreground inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {reward.redeemed
                          ? `${t('ownerReviews.redeemedOn')} ${reward.redeemed_at ? new Date(reward.redeemed_at).toLocaleDateString(locale) : ''}`
                          : expired ? t('ownerReviews.expired') : t(days === 1 ? 'ownerReviews.daysLeft' : 'ownerReviews.daysLeftPlural', { days })}
                      </span>
                      {reward.redeemed ? (
                        <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-500/10 text-green-700 dark:text-green-400 border border-green-500/30">
                          {t('ownerReviews.redeemedTag')}
                        </span>
                      ) : expired ? (
                        <span className="ml-auto text-[10px] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
                          {t('ownerReviews.expired')}
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="ml-auto h-7 text-[11px]"
                          onClick={() => redeemMut.mutate(reward.code)}
                          disabled={redeemMut.isPending}
                        >
                          <Check className="w-3 h-3 mr-1" /> {t('ownerReviews.markRedeemed')}
                        </Button>
                      )}
                    </div>
                  );
                })()}
                {r.rating <= badReviewThreshold && !r.owner_seen && (
                  <div className="mt-2 flex justify-end">
                    <Button size="sm" variant="outline" onClick={() => markSeen.mutate(r.id)} disabled={markSeen.isPending}>
                      <Check className="w-3 h-3 mr-1" /> {t('ownerReviews.markSeen')}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};

import { FeatureGate } from '@/components/FeatureGate';
export { OwnerReviews as OwnerReviewsInner };
const OwnerReviewsGated = () => {
  const { t } = useTranslation();
  return (
    <FeatureGate feature="reviews" blockEntirePage title={t('ownerReviews.gateTitle')}>
      <OwnerReviews />
    </FeatureGate>
  );
};

export default OwnerReviewsGated;
