import { useState } from 'react';
import { Clock, Star, ShoppingBag, MessageSquare, RefreshCw, Receipt, Sparkles, Gift } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useCustomerHistory } from '@/hooks/useCustomerProfile';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { InvoiceModal } from '@/components/InvoiceModal';
import { resetBodyInteractivity } from '@/lib/bodyStyleReset';
import { LoyaltyProfileButton } from '@/components/customer/LoyaltyProfileButton';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';

interface Props {
  restaurantId: string;
  brandColor: string;
  open: boolean;
  onClose: () => void;
  onWriteReview: (orderId: string) => void;
  onTakeSurvey?: (orderId: string | null) => void;
  restaurantName?: string;
  restaurantLogo?: string | null;
  restaurantTagline?: string | null;
  restaurantAddress?: string | null;
  restaurantPhone?: string | null;
  restaurantVatNumber?: string | null;
}

const StatusBadge = ({ status }: { status: string }) => {
  const map: Record<string, { label: string; cls: string; pulse: boolean }> = {
    pending: { label: '⏳ অপেক্ষমাণ', cls: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-400', pulse: true },
    preparing: { label: '🍳 রান্না হচ্ছে', cls: 'bg-blue-500/15 text-blue-700 dark:text-blue-400', pulse: true },
    ready: { label: '✅ প্রস্তুত!', cls: 'bg-green-500/15 text-green-700 dark:text-green-400', pulse: true },
    served: { label: 'Served', cls: 'bg-muted text-muted-foreground', pulse: false },
    cancelled: { label: 'বাতিল', cls: 'bg-destructive/15 text-destructive', pulse: false },
  };
  const m = map[status] || { label: status, cls: 'bg-muted text-muted-foreground', pulse: false };
  return (
    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${m.cls}`}>
      {m.pulse && <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />}
      {m.label}
    </span>
  );
};

type ReceiptOrder = {
  id: string;
  status: string;
  total: number;
  table_number: number;
  created_at: string;
  can_review?: boolean;
  order_items?: Array<{ name: string; quantity: number; price: number }>;
};

export const CustomerHistorySheet = ({
  restaurantId, brandColor, open, onClose, onWriteReview, onTakeSurvey,
  restaurantName, restaurantLogo, restaurantTagline,
  restaurantAddress, restaurantPhone, restaurantVatNumber,
}: Props) => {
  const { data, isLoading, refetch, isFetching } = useCustomerHistory(restaurantId);
  const orders = data?.orders || [];
  const reviews = data?.reviews || [];
  const [tab, setTab] = useState<'orders' | 'reviews'>('orders');
  const [receiptOrder, setReceiptOrder] = useState<ReceiptOrder | null>(null);
  const [sheetHidden, setSheetHidden] = useState(false);

  // When receipt opens we hide the sheet (without unmounting) so the receipt modal
  // is fully interactive. Closing the receipt restores the sheet.
  const openReceipt = (order: ReceiptOrder) => {
    setSheetHidden(true);
    resetBodyInteractivity();
    setReceiptOrder(order);
  };

  const closeReceipt = () => {
    setReceiptOrder(null);
    setSheetHidden(false);
    window.setTimeout(resetBodyInteractivity, 50);
  };

  const { data: appSettings } = useQuery({
    queryKey: ['platform-app-settings'],
    queryFn: async () => {
      const { data } = await (supabase as any).from('platform_settings_public')
        .select('app_name, app_tagline, app_link').eq('id', 1).maybeSingle();
      return data as { app_name: string | null; app_tagline: string | null; app_link: string | null } | null;
    },
  });

  const reviewedOrderIds = new Set(reviews.map((r) => r.order_id));
  const activeOrders = orders.filter((o) => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready');
  const pastOrders = orders.filter((o) => !(o.status === 'pending' || o.status === 'preparing' || o.status === 'ready'));

  // Track which past orders this device already submitted survey for → per-order eligibility
  const deviceId = (typeof window !== 'undefined') ? (localStorage.getItem('flavor_device_id') || '') : '';
  const { data: surveyedOrderIds = [] } = useQuery({
    queryKey: ['surveyed-orders', restaurantId, deviceId],
    enabled: open && !!restaurantId && !!deviceId,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('customer_surveys')
        .select('order_id')
        .eq('restaurant_id', restaurantId)
        .eq('device_id', deviceId);
      return (data || []).map((r: { order_id: string }) => r.order_id).filter(Boolean) as string[];
    },
  });
  const surveyedSet = new Set(surveyedOrderIds);
  // Allow survey for any non-pending/preparing/cancelled order (includes "ready" + "served").
  // Previously only pastOrders were checked, which excluded "ready" orders and kept the button disabled.
  const surveyEligibleOrders = orders.filter(
    (o) => o.status !== 'pending' && o.status !== 'preparing' && o.status !== 'cancelled'
  );
  const eligibleSurveyOrder = surveyEligibleOrders.find((o) => o.id && !surveyedSet.has(o.id)) || null;
  const hasUnsurveyedActive = activeOrders.some((o) => o.id && !surveyedSet.has(o.id));

  return (
    <Sheet open={open && !sheetHidden} onOpenChange={(v) => { if (!v && !receiptOrder) onClose(); }}>
      <SheetContent
        side="bottom"
        className="p-0 max-w-md mx-auto rounded-t-3xl border-t bg-card max-h-[88vh] flex flex-col"
      >
        <SheetHeader className="px-5 pt-5 pb-3 border-b border-border text-left">
          <div className="flex items-center justify-between gap-3 pr-8">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${brandColor}20`, color: brandColor }}
              >
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-base">আপনার History</SheetTitle>
                <SheetDescription className="text-[11px]">
                  সব order, review এবং surprise gift এক জায়গায়
                </SheetDescription>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <LoyaltyProfileButton brandColor={brandColor} />
              <button
                onClick={() => refetch()}
                className="text-muted-foreground hover:text-foreground p-1.5 rounded-full hover:bg-muted transition"
                title="Refresh"
              >
                <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </SheetHeader>

        <div className="flex border-b border-border">
          <button
            onClick={() => setTab('orders')}
            className={`flex-1 py-3 text-xs font-bold transition relative ${tab === 'orders' ? '' : 'text-muted-foreground'}`}
            style={tab === 'orders' ? { color: brandColor } : undefined}
          >
            <ShoppingBag className="w-3.5 h-3.5 inline mr-1" /> Orders ({orders.length})
            {tab === 'orders' && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-0.5 rounded-t" style={{ backgroundColor: brandColor }} />
            )}
          </button>
          <button
            onClick={() => setTab('reviews')}
            className={`flex-1 py-3 text-xs font-bold transition relative ${tab === 'reviews' ? '' : 'text-muted-foreground'}`}
            style={tab === 'reviews' ? { color: brandColor } : undefined}
          >
            <Star className="w-3.5 h-3.5 inline mr-1" /> Reviews ({reviews.length})
            {tab === 'reviews' && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-0.5 rounded-t" style={{ backgroundColor: brandColor }} />
            )}
          </button>
        </div>

        {onTakeSurvey && (eligibleSurveyOrder || hasUnsurveyedActive || pastOrders.length === 0) && (
          <div className="px-4 pt-3">
            <button
              onClick={() => {
                if (!eligibleSurveyOrder) {
                  return; // No eligible past order — should be disabled visually below
                }
                onTakeSurvey(eligibleSurveyOrder.id);
              }}
              disabled={!eligibleSurveyOrder}
              className="w-full rounded-2xl p-3 flex items-center gap-3 text-white shadow-md active:scale-[0.99] transition-transform disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}cc)` }}
            >
              <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <Gift className="w-4 h-4" />
              </div>
              <div className="flex-1 text-left min-w-0">
                <p className="font-extrabold text-sm leading-tight flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  ৫টি প্রশ্নের সার্ভে → Surprise Gift Card!
                </p>
                <p className="text-[11px] opacity-90 leading-tight mt-0.5">
                  {eligibleSurveyOrder
                    ? 'Tap করে শুরু করুন · Download করার মত gift card জিতুন'
                    : 'খাবার সার্ভ হওয়ার পর survey দিতে পারবেন'}
                </p>
              </div>
            </button>
            <p className="text-[10.5px] text-muted-foreground/80 mt-1.5 px-1 leading-tight">
              ℹ️ প্রতি অর্ডারে একবার survey দিতে পারবেন — পরের অর্ডারে আবার নতুন gift card জিততে পারবেন!
            </p>
          </div>
        )}

        {onTakeSurvey && !eligibleSurveyOrder && !hasUnsurveyedActive && pastOrders.length > 0 && (
          <div className="px-4 pt-3">
            <div className="w-full rounded-2xl p-3 bg-muted/60 border border-border text-center">
              <p className="text-xs font-semibold text-muted-foreground">
                ✅ এই অর্ডারের জন্য survey দেওয়া হয়ে গেছে
              </p>
              <p className="text-[10.5px] text-muted-foreground/80 mt-1 leading-tight">
                পরের অর্ডার serve হলে আবার নতুন gift card জিততে পারবেন!
              </p>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 rounded-xl bg-muted/40 animate-pulse" />
              ))}
            </div>
          ) : tab === 'orders' ? (
            orders.length === 0 ? (
              <div className="text-center py-12">
                <ShoppingBag className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">এখনো কোনো order নেই</p>
                <p className="text-[11px] text-muted-foreground/70 mt-1">Order দিলে এখানে real-time status দেখাবে</p>
              </div>
            ) : (
              <>
                {activeOrders.length > 0 && (
                  <>
                    {/* Bill-ready reminder for active orders (dine-in QR flow) */}
                    <div className="mb-3 p-3 rounded-2xl bg-amber-50 border border-amber-200 dark:bg-amber-950/30 dark:border-amber-900">
                      <div className="flex items-start gap-2.5">
                        <span className="text-lg leading-none shrink-0">💰</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[12px] font-bold text-amber-900 dark:text-amber-200 leading-tight">
                            বিল প্রস্তুত রাখুন
                          </p>
                          <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-snug mt-0.5">
                            ওয়েটার সার্ভ করার সময় বিল নিতে আসবেন। দয়া করে টাকা ready রাখুন।
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: brandColor }} />
                      <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: brandColor }}>
                        🟢 Active Orders ({activeOrders.length})
                      </p>
                    </div>
                    <div className="space-y-2.5 mb-5">
                      {activeOrders.map((o) => (
                        <OrderCard
                          key={o.id}
                          order={o}
                          reviewed={reviewedOrderIds.has(o.id)}
                          brandColor={brandColor}
                          highlighted
                          onWriteReview={() => { onClose(); onWriteReview(o.id); }}
                          onShowReceipt={() => openReceipt(o)}
                        />
                      ))}
                    </div>
                  </>
                )}
                {pastOrders.length > 0 && (
                  <>
                    {activeOrders.length > 0 && (
                      <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground mb-2">
                        Past Orders ({pastOrders.length})
                      </p>
                    )}
                    <div className="space-y-2.5">
                      {pastOrders.map((o) => (
                        <OrderCard
                          key={o.id}
                          order={o}
                          reviewed={reviewedOrderIds.has(o.id)}
                          brandColor={brandColor}
                          onWriteReview={() => { onClose(); onWriteReview(o.id); }}
                          onShowReceipt={() => openReceipt(o)}
                        />
                      ))}
                    </div>
                  </>
                )}
              </>
            )
          ) : reviews.length === 0 ? (
            <div className="text-center py-12">
              <Star className="w-10 h-10 text-muted-foreground/40 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">এখনো কোনো review দেননি</p>
              <p className="text-[11px] text-muted-foreground/70 mt-1">Order serve হলে review দিতে পারবেন</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {reviews.map((r) => (
                <div key={r.id} className="bg-background rounded-xl p-3 border border-border">
                  <div className="flex items-center gap-1 mb-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className="w-3.5 h-3.5"
                        style={{ color: n <= r.rating ? brandColor : 'hsl(var(--muted-foreground) / 0.3)' }}
                        fill={n <= r.rating ? brandColor : 'transparent'}
                      />
                    ))}
                    <span className="ml-auto text-[10px] text-muted-foreground">
                      {new Date(r.created_at).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                  {r.comment && <p className="text-xs text-foreground/80 mt-1">{r.comment}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </SheetContent>

      {receiptOrder && restaurantName && (
        <InvoiceModal
          open={!!receiptOrder}
          onClose={closeReceipt}
          orderId={receiptOrder.id}
          customerName="Guest"
          tableNumber={receiptOrder.table_number}
          items={receiptOrder.order_items || []}
          total={Number(receiptOrder.total)}
          restaurantName={restaurantName}
          restaurantLogo={restaurantLogo}
          restaurantTagline={restaurantTagline}
          brandColor={brandColor}
          restaurantAddress={restaurantAddress}
          restaurantPhone={restaurantPhone}
          restaurantVatNumber={restaurantVatNumber}
          appName={appSettings?.app_name || 'Flavor!'}
          appTagline={appSettings?.app_tagline || 'Smart QR Ordering'}
          appLink={appSettings?.app_link}
          createdAt={receiptOrder.created_at}
        />
      )}
    </Sheet>
  );
};

const OrderCard = ({
  order,
  reviewed,
  brandColor,
  highlighted,
  onWriteReview,
  onShowReceipt,
}: {
  order: {
    id: string;
    status: string;
    total: number;
    table_number: number;
    created_at: string;
    can_review?: boolean;
    order_items?: Array<{ name: string; quantity: number; price: number }>;
  };
  reviewed: boolean;
  brandColor: string;
  highlighted?: boolean;
  onWriteReview: () => void;
  onShowReceipt: () => void;
}) => {
  const items = order.order_items || [];
  return (
    <div
      className={`rounded-xl p-3 border transition ${
        highlighted ? 'border-2 shadow-sm' : 'border-border bg-background'
      }`}
      style={highlighted ? { borderColor: brandColor, backgroundColor: `${brandColor}08` } : undefined}
    >
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[11px] text-muted-foreground">
          Table {order.table_number} ·{' '}
          {new Date(order.created_at).toLocaleString('bn-BD', {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
        <StatusBadge status={order.status} />
      </div>
      <div className="text-xs text-foreground space-y-0.5 mb-2">
        {items.slice(0, 3).map((it, i) => (
          <div key={i} className="flex justify-between">
            <span className="truncate pr-2">{it.name} ×{it.quantity}</span>
            <span className="text-muted-foreground shrink-0">${(Number(it.price) * it.quantity).toFixed(2)}</span>
          </div>
        ))}
        {items.length > 3 && (
          <p className="text-[10px] text-muted-foreground">+{items.length - 3} more</p>
        )}
      </div>
      <div className="flex items-center justify-between pt-2 border-t border-border gap-2">
        <span className="font-bold text-sm" style={{ color: brandColor }}>
          ${Number(order.total).toFixed(2)}
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-[11px] px-2"
            onClick={onShowReceipt}
            title="Receipt দেখুন"
          >
            <Receipt className="w-3 h-3 mr-1" /> Receipt
          </Button>
          {!reviewed && order.can_review !== false && (order.status === 'served' || order.status === 'ready') ? (
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={onWriteReview}>
              <MessageSquare className="w-3 h-3 mr-1" /> Review
            </Button>
          ) : reviewed ? (
            <span className="text-[10px] text-muted-foreground">✓ Reviewed</span>
          ) : order.can_review === false ? (
            <span className="text-[10px] text-muted-foreground">⏳ Sync হলে review দেয়া যাবে</span>
          ) : null}
        </div>
      </div>
    </div>
  );
};
