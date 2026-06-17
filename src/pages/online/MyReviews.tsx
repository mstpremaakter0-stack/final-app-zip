import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Star, Camera, Loader2, Image as ImageIcon, CheckCircle2, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useMyReviewableOrders } from '@/hooks/useOnlineReviews';
import ReviewComposerDialog from '@/components/online/ReviewComposerDialog';

function Stars({ value, size = 'md' }: { value: number; size?: 'sm' | 'md' | 'lg' }) {
  const cls = size === 'lg' ? 'h-8 w-8' : size === 'sm' ? 'h-3.5 w-3.5' : 'h-5 w-5';
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${cls} ${n <= value ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/40'}`}
        />
      ))}
    </div>
  );
}

export default function MyReviews() {
  const nav = useNavigate();
  const { data: orders = [], isLoading } = useMyReviewableOrders();
  const [openOrder, setOpenOrder] = useState<any | null>(null);

  const reviewed = useMemo(() => orders.filter((o: any) => o.review), [orders]);
  const pending = useMemo(() => orders.filter((o: any) => !o.review), [orders]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-50/40 to-background pb-20">
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-border">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button size="icon" variant="ghost" onClick={() => nav(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1">
            <h1 className="text-base font-bold flex items-center gap-1.5">
              <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" /> আমার রিভিউ
            </h1>
            <p className="text-[11px] text-muted-foreground">
              যে রেস্টুরেন্টে অর্ডার করেছেন সেখানে খাবারের রিভিউ দিন
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-4 space-y-5">
        {isLoading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : orders.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="p-8 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-full bg-pink-100 flex items-center justify-center">
                <Star className="h-7 w-7 text-[#D6246E]" />
              </div>
              <p className="font-semibold">এখনো রিভিউ দেওয়ার মতো কোনো অর্ডার নেই</p>
              <p className="text-sm text-muted-foreground">
                অর্ডার ডেলিভারি হলে এখান থেকে রিভিউ দিতে পারবেন
              </p>
              <Link to="/order">
                <Button className="bg-[#D6246E] hover:bg-[#b91e5d]">অর্ডার করুন</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <>
            {pending.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-2 px-1">
                  <h2 className="text-sm font-bold">⏳ রিভিউ অপেক্ষমাণ</h2>
                  <Badge variant="secondary">{pending.length}</Badge>
                </div>
                <div className="space-y-3">
                  {pending.map((o: any) => (
                    <OrderRow key={o.id} order={o} onClick={() => setOpenOrder(o)} />
                  ))}
                </div>
              </section>
            )}

            {reviewed.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-2 px-1">
                  <h2 className="text-sm font-bold">✅ আমার দেওয়া রিভিউ</h2>
                  <Badge variant="secondary">{reviewed.length}</Badge>
                </div>
                <div className="space-y-3">
                  {reviewed.map((o: any) => (
                    <OrderRow key={o.id} order={o} onClick={() => setOpenOrder(o)} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {openOrder && (
        <ReviewComposerDialog
          order={openOrder}
          open={!!openOrder}
          onOpenChange={(v) => !v && setOpenOrder(null)}
          existingReview={openOrder.review ?? null}
        />
      )}
    </div>
  );
}

function OrderRow({ order, onClick }: { order: any; onClick: () => void }) {
  const r = order.review;
  const itemCount = Array.isArray(order.items) ? order.items.length : 0;
  const firstItems = (order.items || []).slice(0, 2).map((i: any) => i.name).join(', ');
  return (
    <Card className="overflow-hidden hover:shadow-md transition cursor-pointer" onClick={onClick}>
      <CardContent className="p-3.5">
        <div className="flex gap-3">
          <div className="w-12 h-12 rounded-xl bg-pink-100 overflow-hidden flex-shrink-0 flex items-center justify-center">
            {order.restaurants?.logo_url ? (
              <img src={order.restaurants.logo_url} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async"/>
            ) : (
              <ImageIcon className="h-5 w-5 text-[#D6246E]" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-sm truncate">
                  {order.restaurants?.name || 'Restaurant'}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {firstItems}
                  {itemCount > 2 ? ` +${itemCount - 2}` : ''}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{order.order_code}</p>
              </div>
              {r ? (
                <Badge className="bg-green-100 text-green-700 hover:bg-green-100 gap-1 flex-shrink-0">
                  <CheckCircle2 className="h-3 w-3" /> দেওয়া
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[#D6246E] border-[#D6246E]/40 flex-shrink-0">
                  নতুন
                </Badge>
              )}
            </div>

            <div className="flex items-center justify-between mt-2">
              {r ? (
                <div className="flex items-center gap-2">
                  <Stars value={r.rating} size="sm" />
                  {r.photo_urls?.length > 0 && (
                    <span className="text-[10px] text-muted-foreground flex items-center gap-0.5">
                      <Camera className="h-3 w-3" /> {r.photo_urls.length}
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-[11px] text-muted-foreground">
                  {new Date(order.created_at).toLocaleDateString('bn-BD')}
                </span>
              )}
              <button className="text-[11px] font-semibold text-[#D6246E] flex items-center gap-0.5">
                {r ? (
                  <>
                    <Pencil className="h-3 w-3" /> এডিট
                  </>
                ) : (
                  <>রিভিউ দিন →</>
                )}
              </button>
            </div>

            {r?.comment && (
              <p className="text-xs text-muted-foreground mt-1.5 line-clamp-2 italic">
                "{r.comment}"
              </p>
            )}
            {r?.photo_urls?.length > 0 && (
              <div className="flex gap-1 mt-2">
                {r.photo_urls.slice(0, 5).map((u: string, i: number) => (
                  <img
                    key={i}
                    src={u}
                    alt=""
                    className="w-10 h-10 rounded object-cover border"
                  loading="lazy" decoding="async"/>
                ))}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
