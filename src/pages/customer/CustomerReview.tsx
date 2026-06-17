import { RestaurantTrackingLoader } from '@/components/RestaurantTrackingLoader';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Minus, Plus, Trash2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useCustomerCart, CustomerMenuItem } from '@/lib/customerCart';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getDeviceId } from '@/lib/customerDevice';
import { imgCard, imgThumb } from '@/lib/imageTransform';
import { rememberRestaurantOrder } from '@/lib/customerMemory';
import { setStoredCustomerPhone } from '@/hooks/useCustomerProfile';

import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { Suspense } from 'react';
const InvoiceModal = lazyWithRetry(() => import('@/components/InvoiceModal').then(m => ({ default: m.InvoiceModal })));
import { UpsellModal } from '@/components/UpsellModal';
import { useUpsellSuggestions, UpsellSuggestion } from '@/hooks/useUpsellRules';
import { LoyaltyRedeem } from '@/components/customer/LoyaltyRedeem';
import { RewardCouponInput } from '@/components/customer/RewardCouponInput';
import { TipSelector } from '@/components/customer/TipSelector';
const CustomerHistorySheet = lazyWithRetry(() => import('@/components/CustomerHistorySheet').then(m => ({ default: m.CustomerHistorySheet })));
import { useActiveLoyaltyOffer, computeOfferDiscount } from '@/hooks/useLoyaltyOffers';
import { useLoyaltyWallet } from '@/hooks/useLoyaltyWallet';
import { useBestLoyaltyDiscount } from '@/hooks/useMemberships';
import { useActiveBogoRules } from '@/hooks/useBogoRules';
import { usePublicLoyaltySettings, useCustomerOrderCount } from '@/hooks/useLoyaltySettings';
import { enqueue } from '@/lib/offlineQueue';
import { IfFeature } from '@/components/IfFeature';
import { useRestaurantTier } from '@/hooks/useRestaurantTier';
import { useOnlineStatus } from '@/hooks/useOfflineSync';
import { Coins, Crown, WifiOff, Gift, Clock, X } from 'lucide-react';
import { useActiveRewards } from '@/hooks/useActiveRewards';
import { PolicyAgreementNote } from '@/components/PolicyAgreementNote';

const CustomerReview = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { slug, tableNum } = useParams();
  const { items, restaurantId, customerName, setCustomerName, updateQuantity, getTotal, clear, addItem, orderType } = useCustomerCart();
  const [submitting, setSubmitting] = useState(false);
  const [showSpinPrompt, setShowSpinPrompt] = useState(false);
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);
  const [spinPhone, setSpinPhone] = useState('');
  const [spinning, setSpinning] = useState(false);
  const [showInvoice, setShowInvoice] = useState(false);
  const [pendingInvoiceOpen, setPendingInvoiceOpen] = useState(false);
  const [showUpsellModal, setShowUpsellModal] = useState(false);
  const [upsellShown, setUpsellShown] = useState(false);
  const [loyalty, setLoyalty] = useState<{ phone: string; pin: string; points: number; discount: number } | null>(null);
  const [tip, setTip] = useState<{ amount: number; staffId: string | null }>({ amount: 0, staffId: null });
  const [rewardCoupon, setRewardCoupon] = useState<{ code: string; discount: number; source: 'review' | 'spin' | 'survey' } | null>(null);
  const [expiryBannerDismissed, setExpiryBannerDismissed] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [nameError, setNameError] = useState('');
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const online = useOnlineStatus();
  const [invoiceData, setInvoiceData] = useState<{
    orderId: string;
    items: Array<{ name: string; quantity: number; price: number }>;
    total: number;
    customerName: string;
    customerPhone?: string | null;
    loyaltyDiscount?: number;
    loyaltyOfferDiscount?: number;
    loyaltyPointsRedeemed?: number;
    tipAmount?: number;
    platformFee?: number;
    paymentMethod?: string;
    orderType?: string;
  } | null>(null);
  const subtotal = getTotal();
  const loyaltyDiscount = loyalty?.discount || 0;
  const { session: loyaltySession, info: loyaltyWalletInfo, refresh: refreshLoyaltyWallet } = useLoyaltyWallet();
  const { data: activeOffer } = useActiveLoyaltyOffer(restaurantId ?? undefined);
  const { data: bestDiscount } = useBestLoyaltyDiscount(restaurantId ?? undefined, loyaltySession?.phone);
  const { data: bogoRules = [] } = useActiveBogoRules(restaurantId ?? undefined);
  const { data: loyaltyMeta } = usePublicLoyaltySettings(restaurantId ?? undefined);
  const customerPhone = loyaltySession?.phone ?? null;
  const { data: prevOrderCount = 0 } = useCustomerOrderCount(customerPhone, restaurantId ?? undefined, loyaltyMeta?.vip_window_days ?? 30);

  // Expiring coupons (within 24h) — for reminder banner
  const { data: activeRewards = [] } = useActiveRewards(restaurantId ?? undefined, customerPhone ?? undefined);
  const expiringCoupon = (() => {
    if (rewardCoupon) return null; // already applied — no need to remind
    const in24h = Date.now() + 24 * 3600 * 1000;
    const soon = activeRewards.filter((r) => new Date(r.expires_at).getTime() <= in24h);
    if (!soon.length) return null;
    return soon.sort((a, b) => b.discount_percent - a.discount_percent)[0];
  })();

  // Compute BOGO free items based on cart
  const bogoApplied = (() => {
    const result: Array<{ rule_id: string; menu_item_id: string; name: string; image: string | null; original_price: number; discounted_price: number; quantity: number }> = [];
    for (const rule of bogoRules) {
      const triggerItem = items.find((i) => i.id === rule.trigger_item_id);
      if (!triggerItem) continue;
      const triggerCount = Math.floor(triggerItem.quantity / rule.trigger_quantity);
      if (triggerCount <= 0) continue;
      const freeItem = rule.free_item;
      if (!freeItem) continue;
      const discounted = Number(freeItem.price) * (1 - rule.discount_percent / 100);
      result.push({
        rule_id: rule.id,
        menu_item_id: freeItem.id,
        name: freeItem.name,
        image: freeItem.image,
        original_price: Number(freeItem.price),
        discounted_price: Math.max(0, discounted),
        quantity: triggerCount,
      });
    }
    return result;
  })();
  const bogoSavings = bogoApplied.reduce((s, b) => s + (b.original_price - b.discounted_price) * b.quantity, 0);

  // best discount = max(membership %, offer %) — auto-applied for logged-in members
  const bestPct = loyaltySession ? Number(bestDiscount?.discount_percent || 0) : 0;
  const offerPct = activeOffer?.success ? Number(activeOffer.discount_percent || 0) : 0;
  const useMembership = loyaltySession && bestDiscount?.source === 'membership' && bestPct > 0;
  const memberOfferDiscount = useMembership
    ? Math.round((subtotal * bestPct) / 100 * 100) / 100
    : (loyaltySession ? computeOfferDiscount(subtotal, activeOffer) : 0);
  const bogoExtraCost = bogoApplied.reduce((s, b) => s + b.discounted_price * b.quantity, 0);
  const rewardDiscount = rewardCoupon?.discount || 0;

  // Welcome/VIP auto-discount (only if better than membership/offer already applied)
  // Double-guard: prevOrderCount === 0 AND wallet's welcome_discount_used flag is false
  const isFirstTimeCustomer = !!loyaltySession && prevOrderCount === 0 && !loyaltyWalletInfo?.welcome_discount_used;
  const isVipCustomer = !!loyaltySession && loyaltyMeta?.vip_enabled && prevOrderCount >= (loyaltyMeta?.vip_order_threshold ?? 5);
  let welcomeVipDiscount = 0;
  let welcomeVipLabel = '';
  if (isVipCustomer && (loyaltyMeta?.vip_discount_percent ?? 0) > 0) {
    welcomeVipDiscount = Math.round((subtotal * Number(loyaltyMeta!.vip_discount_percent)) / 100 * 100) / 100;
    welcomeVipLabel = t('review.vipCustomer', { percent: loyaltyMeta!.vip_discount_percent });
  } else if (isFirstTimeCustomer && loyaltyMeta?.welcome_enabled && (loyaltyMeta?.welcome_discount_percent ?? 0) > 0) {
    welcomeVipDiscount = Math.round((subtotal * Number(loyaltyMeta.welcome_discount_percent)) / 100 * 100) / 100;
    welcomeVipLabel = t('review.welcomeDiscount', { percent: loyaltyMeta.welcome_discount_percent });
  }
  // Don't double-stack with membership/offer — pick the larger
  const finalAutoDiscount = Math.max(memberOfferDiscount, welcomeVipDiscount);
  const useWelcomeVip = welcomeVipDiscount > memberOfferDiscount && welcomeVipDiscount > 0;

  const total = Math.max(0, subtotal - loyaltyDiscount - finalAutoDiscount - rewardDiscount) + (tip.amount || 0) + bogoExtraCost;

  const { data: restaurant } = useQuery({
    queryKey: ['restaurant-by-slug', slug],
    enabled: !!slug,
    queryFn: async () => {
      const { data } = await (supabase as any).from('restaurants_public')
        .select('id, name, logo_url, primary_color, tagline, address, fb_pixel_id, ga_measurement_id')
        .eq('slug', slug!).maybeSingle();
      return data as any;
    },
  });
  const { data: appSettings } = useQuery({
    queryKey: ['platform-app-settings'],
    queryFn: async () => {
      const { data } = await (supabase as any).from('platform_settings_public')
        .select('app_name, app_tagline, app_link').eq('id', 1).maybeSingle();
      return data as { app_name: string | null; app_tagline: string | null; app_link: string | null } | null;
    },
  });

  // Feature gating (customer-side, public view)
  const { hasFeature: hasReviewFeature } = useRestaurantTier(restaurantId ?? undefined);
  const upsellEnabled = hasReviewFeature('upsell');

  // Smart upsell suggestions (owner-configured rules) — only when upsell feature on
  const cartIds = items.map((i) => i.id);
  const { data: smartSuggestionsRaw = [] } = useUpsellSuggestions(restaurantId ?? undefined, cartIds);
  const smartSuggestions = upsellEnabled ? smartSuggestionsRaw : [];

  // Fallback: hot-deal suggestions for inline strip
  const { data: suggestions = [] } = useQuery({
    queryKey: ['fallback-suggestions', restaurantId, cartIds.join(',')],
    enabled: !!restaurantId && items.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from('menu_items')
        .select('id, name, name_bn, description, price, category, image, is_available, is_hot_deal')
        .eq('restaurant_id', restaurantId!)
        .eq('is_available', true)
        .eq('is_hot_deal', true)
        .limit(6);
      return ((data || []) as CustomerMenuItem[]).filter((m) => !cartIds.includes(m.id)).slice(0, 3);
    },
  });

  const handleUpsellAdd = (s: UpsellSuggestion) => {
    addItem({
      id: s.suggested_item_id,
      name: s.name,
      price: Number(s.final_price),
      image: s.image,
      category: s.category,
      description: s.description,
      is_hot_deal: false,
    });
    toast({ title: t('review.addedToast'), description: `${s.name} (৳${Number(s.final_price).toFixed(2)})` });
  };

  const focusNameField = () => {
    setNameError(t('review.enterName'));
    nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    nameInputRef.current?.focus();
    toast({ title: t('review.nameToast'), description: t('review.nameToastDesc'), variant: 'destructive' });
  };

  const handlePlaceOrderClick = () => {
    if (!customerName.trim()) return focusNameField();
    if (!items.length) return toast({ title: t('review.cartEmpty'), variant: 'destructive' });
    if (!upsellShown && smartSuggestions.length > 0) {
      setUpsellShown(true);
      setShowUpsellModal(true);
      return;
    }
    placeOrder();
  };


  const placeOrder = async () => {
    if (!customerName.trim()) return focusNameField();
    if (!items.length) return toast({ title: t('review.cartEmpty'), variant: 'destructive' });

    setSubmitting(true);

    // Resolve restaurantId
    let rid = restaurantId;
    if (!rid && slug) {
      const { data: r } = await (supabase as any).from('restaurants_public').select('id').eq('slug', slug).maybeSingle();
      rid = r?.id ?? null;
    }
    if (!rid) {
      setSubmitting(false);
      return toast({ title: t('review.restaurantNotLoaded'), description: t('review.restaurantNotLoadedDesc'), variant: 'destructive' });
    }

    // Lookup table_id
    const { data: tableRow } = await supabase
      .from('restaurant_tables')
      .select('id')
      .eq('restaurant_id', rid)
      .eq('table_number', Number(tableNum))
      .maybeSingle();

    // Generate id client-side so we don't need SELECT permission after insert
    const orderId = crypto.randomUUID();
    const deviceId = getDeviceId();
    const isTakeaway = orderType === 'takeaway';
    const pickupCode = isTakeaway
      ? `T${Math.floor(1000 + Math.random() * 9000)}`
      : null;
    const orderPayload = {
      id: orderId,
      restaurant_id: rid,
      table_id: tableRow?.id ?? null,
      table_number: Number(tableNum),
      customer_name: customerName.trim(),
      device_id: deviceId,
      total,
      status: 'pending',
      order_type: isTakeaway ? 'pre_order_takeaway' : 'dine_in',
      pickup_code: pickupCode,
      loyalty_phone: loyalty?.phone ?? loyaltySession?.phone ?? null,
      loyalty_points_redeemed: loyalty?.points ?? 0,
      loyalty_discount_amount: loyalty?.discount ?? 0,
      loyalty_offer_id: !useWelcomeVip && memberOfferDiscount > 0 ? activeOffer?.id ?? null : null,
      loyalty_offer_discount: finalAutoDiscount,
      customer_phone: loyalty?.phone ?? loyaltySession?.phone ?? null,
      tip_amount: tip.amount || 0,
      tip_staff_id: tip.amount > 0 ? tip.staffId : null,
    };
    // Build item rows with client-side UUIDs so we can attach add-ons without
    // needing SELECT permission on order_items (RLS blocks anon SELECT → RETURNING fails).
    const customerItemRows = items.map((i) => ({
      id: crypto.randomUUID(),
      order_id: orderId,
      menu_item_id: i.id,
      name: i.name,
      image: (i as { image?: string | null }).image ?? null,
      price: Number(i.price) + i.addons.reduce((s, a) => s + Number(a.extra_price || 0), 0),
      quantity: i.quantity,
    }));
    const bogoItemRows = bogoApplied.map((b) => ({
      id: crypto.randomUUID(),
      order_id: orderId,
      menu_item_id: b.menu_item_id,
      name: `🎁 ${b.name} (BOGO)`,
      image: (b as { image?: string | null }).image ?? null,
      price: b.discounted_price,
      quantity: b.quantity,
    }));

    // Build add-on rows tied to client-generated item IDs
    const addonRows: { order_item_id: string; addon_option_id: string | null; name: string; extra_price: number; note: string | null }[] = [];
    items.forEach((cartItem, idx) => {
      const orderItemId = customerItemRows[idx].id;
      for (const a of cartItem.addons) {
        addonRows.push({
          order_item_id: orderItemId,
          addon_option_id: a.addon_option_id,
          name: a.name,
          extra_price: Number(a.extra_price || 0),
          note: null,
        });
      }
      if (cartItem.note) {
        addonRows.push({
          order_item_id: orderItemId,
          addon_option_id: null,
          name: t('review.noteLabel'),
          extra_price: 0,
          note: cartItem.note,
        });
      }
    });

    // Atomic backend call — order + items + addons in one transaction
    const { data: rpcData, error: oErr } = await supabase.rpc('place_customer_order' as any, {
      _payload: orderPayload as any,
      _items: [...customerItemRows, ...bogoItemRows] as any,
      _addons: addonRows as any,
    });
    const rpcRes = rpcData as { success?: boolean; error?: string; order_id?: string } | null;

    // Save customer name to profile (best-effort)
    supabase.rpc('upsert_customer_profile', {
      _device_id: deviceId,
      _restaurant_id: rid,
      _name: customerName.trim(),
    }).then(() => {});

    if (oErr || !rpcRes?.success) {
      const errMsg = rpcRes?.error || oErr?.message || 'Unknown error';
      const isCreditBlock = errMsg.includes('RESTAURANT_CREDIT_EXHAUSTED');
      if (!online && !isCreditBlock) {
        await enqueue({
          kind: 'customer_order',
          payload: orderPayload,
          items: [...customerItemRows, ...bogoItemRows],
          client_uuid: orderId,
          created_at: Date.now(),
        });
        setSubmitting(false);
        toast({ title: t('review.savedOffline'), description: t('review.savedOfflineDesc') });
        clear();
        return;
      }
      setSubmitting(false);
      console.error('Order RPC failed:', errMsg);
      return toast({
        title: isCreditBlock ? t('review.tempUnavailable') : t('review.orderFailed'),
        description: isCreditBlock ? t('review.tempUnavailableDesc') : errMsg,
        variant: 'destructive',
      });
    }

    setSubmitting(false);
    console.log('[order] placed', { orderId });

    // Apply loyalty redeem (server-side debit) — best effort, won't block order if fails
    if (loyalty && loyalty.points > 0) {
      try {
        const { data: rdata, error: rerr } = await supabase.rpc('loyalty_apply_redeem', {
          _phone: loyalty.phone,
          _pin: loyalty.pin,
          _order_id: orderId,
          _points: loyalty.points,
        });
        const rres = rdata as { success?: boolean; error?: string };
        if (rerr || !rres?.success) {
          toast({ title: t('review.loyaltyRedeemFailed'), description: rres?.error || rerr?.message || t('review.tryLater'), variant: 'destructive' });
        } else {
          // Refresh wallet balance so UI shows updated (deducted) points
          refreshLoyaltyWallet();
        }
      } catch (e) {
        console.error('[order] loyalty redeem step failed', e);
      }
    }

    // Mark welcome discount as used (one-time only) — best effort
    if (useWelcomeVip && isFirstTimeCustomer && loyaltySession) {
      try {
        await (supabase as any).rpc('loyalty_mark_welcome_used', {
          _phone: loyaltySession.phone,
          _pin: loyaltySession.pin,
        });
        // Refresh wallet so the welcome_discount_used flag updates in cache
        refreshLoyaltyWallet();
      } catch (e) {
        console.error('[order] mark welcome used failed', e);
      }
    }

    // Capture invoice data BEFORE clearing the cart
    const createdAt = new Date().toISOString();
    const rememberedItems = [
      ...items.map((i) => ({ name: i.name, quantity: i.quantity, price: Number(i.price) })),
      ...bogoApplied.map((b) => ({
        name: `🎁 ${b.name} (BOGO)`,
        quantity: b.quantity,
        price: Number(b.discounted_price),
      })),
    ];
    try {
      setInvoiceData({
        orderId,
        items: rememberedItems,
        total,
        customerName: customerName.trim(),
        customerPhone: loyalty?.phone ?? loyaltySession?.phone ?? null,
        loyaltyDiscount: loyalty?.discount ?? 0,
        loyaltyOfferDiscount: finalAutoDiscount,
        loyaltyPointsRedeemed: loyalty?.points ?? 0,
        tipAmount: tip.amount || 0,
        paymentMethod: 'cash_at_restaurant',
        orderType: isTakeaway ? 'pre_order_takeaway' : 'dine_in',
      });
    } catch (e) {
      console.error('[order] setInvoiceData failed', e);
    }

    try {
      rememberRestaurantOrder({
        restaurantId: rid,
        customerName: customerName.trim(),
        order: {
          id: orderId,
          createdAt,
          tableNumber: Number(tableNum),
          total,
          status: 'pending',
          customerName: customerName.trim(),
          items: rememberedItems,
        },
      });
    } catch (e) {
      console.error('[order] rememberRestaurantOrder failed', e);
    }

    // Fire restaurant-scoped Purchase event (Meta Pixel + GA4)
    try {
      const { trackPurchase } = await import('@/lib/trackingEvents');
      trackPurchase((restaurant as any)?.fb_pixel_id ?? null, (restaurant as any)?.ga_measurement_id ?? null, {
        value: total, orderId,
      });
    } catch (e) { console.error('[order] trackPurchase failed', e); }

    try { clear(); } catch (e) { console.error('[order] clear cart failed', e); }
    toast({ title: t('review.orderPlacedToast'), description: t('review.orderPlacedToastDesc', { table: tableNum }) });

    // Spin the Wheel prompt — ALWAYS run
    setPlacedOrderId(orderId);
    setShowSpinPrompt(true);
  };

  useEffect(() => {
    if (showSpinPrompt || !pendingInvoiceOpen) return;

    const timeoutId = window.setTimeout(() => {
      setShowInvoice(true);
      setPendingInvoiceOpen(false);
    }, 40);

    return () => window.clearTimeout(timeoutId);
  }, [pendingInvoiceOpen, showSpinPrompt]);

  const openInvoice = () => {
    setPendingInvoiceOpen(true);
    setShowSpinPrompt(false);
  };

  const startSpin = async () => {
    if (!placedOrderId) return;
    const digits = spinPhone.replace(/\D/g, '');
    const phoneToUse = digits.length >= 10 ? digits : `anon${placedOrderId.replace(/-/g, '').slice(0, 12)}`;
    if (digits.length >= 10) setStoredCustomerPhone(digits);
    setSpinning(true);
    const { data, error } = await supabase.rpc('process_spin', { _order_id: placedOrderId, _phone: phoneToUse });
    setSpinning(false);
    if (error) {
      return toast({ title: t('review.spinFailed'), description: error.message, variant: 'destructive' });
    }
    const res = data as {
      success?: boolean;
      error?: string;
      result_id?: string;
      prize_label?: string;
      prize_type?: string;
      prize_value?: number;
      won?: boolean;
    };
    if (!res?.success) {
      const msg = res?.error === 'already_won'
        ? t('review.alreadyWon')
        : res?.error === 'blacklisted' ? t('review.blocked') : res?.error || t('review.tryLater');
      toast({ title: t('review.spinUnavailable'), description: msg, variant: 'destructive' });
      navigate(`/r/${slug}/t/${tableNum}`);
      return;
    }
    const spinResult = {
      id: res.result_id!,
      customer_phone: phoneToUse,
      prize_label: res.prize_label || t('review.betterLuck'),
      prize_type: res.prize_type || 'empty',
      prize_value: res.prize_value || 0,
      status: res.won ? 'won' : 'lost',
    };
    try { sessionStorage.setItem(`spin_result_${res.result_id}`, JSON.stringify(spinResult)); } catch {}
    setShowSpinPrompt(false);
    navigate(`/r/${slug}/t/${tableNum}/spin/${res.result_id}?p=${phoneToUse}`, { state: { spinResult } });
  };

  const skipSpin = async () => {
    if (!placedOrderId) {
      setShowSpinPrompt(false);
      navigate(`/r/${slug}/t/${tableNum}`);
      return;
    }
    const anonPhone = `anon${placedOrderId.replace(/-/g, '').slice(0, 12)}`;
    setSpinning(true);
    const { data, error } = await supabase.rpc('process_spin', { _order_id: placedOrderId, _phone: anonPhone });
    setSpinning(false);
    if (error || !(data as { success?: boolean })?.success) {
      setShowSpinPrompt(false);
      navigate(`/r/${slug}/t/${tableNum}`);
      return;
    }
    const res = data as {
      result_id?: string;
      prize_label?: string;
      prize_type?: string;
      prize_value?: number;
      won?: boolean;
    };
    const spinResult = {
      id: res.result_id!,
      customer_phone: anonPhone,
      prize_label: res.prize_label || t('review.betterLuck'),
      prize_type: res.prize_type || 'empty',
      prize_value: res.prize_value || 0,
      status: res.won ? 'won' : 'lost',
    };
    try { sessionStorage.setItem(`spin_result_${res.result_id}`, JSON.stringify(spinResult)); } catch {}
    setShowSpinPrompt(false);
    navigate(`/r/${slug}/t/${tableNum}/spin/${res.result_id}?p=${anonPhone}`, { state: { spinResult } });
  };

  // Close all open dialogs FIRST, then navigate after Radix has had a frame
  // to unmount its overlays. Without this delay, the overlay/scroll-lock can
  // leak into the next route and block all clicks (only scroll works).
  const closeDialog = () => {
    if (pendingInvoiceOpen) return;
    setShowSpinPrompt(false);
    setShowInvoice(false);
    setShowHistory(false);
    setShowUpsellModal(false);
    setTimeout(() => navigate(`/r/${slug}/t/${tableNum}`), 80);
  };

  return (
    <div className="min-h-screen bg-background max-w-md mx-auto pb-32">
      <RestaurantTrackingLoader restaurantId={(restaurant as any)?.id} />
      <div className="sticky top-0 z-10 bg-background/80 backdrop-blur-lg px-4 pt-6 pb-3 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-1"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="text-xl font-extrabold">{t('review.title')}</h1>
      </div>

      <div className="px-4">
        <div className="flex items-center justify-between bg-card rounded-xl p-3 border border-border mb-4">
          <span className="text-sm text-muted-foreground">{t('review.tableLabel')}</span>
          <span className="bg-secondary text-secondary-foreground px-2.5 py-0.5 rounded-full text-xs font-bold">
            {String(tableNum).padStart(2, '0')}
          </span>
        </div>



        {/* Loyalty / Welcome / VIP auto-discount banner */}
        {finalAutoDiscount > 0 && (
          <div className="mb-4 rounded-2xl border-2 border-primary/30 bg-gradient-to-r from-primary/10 to-primary/5 p-3 flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
              {useWelcomeVip || useMembership ? <Crown className="w-5 h-5 text-primary" /> : <Coins className="w-5 h-5 text-primary" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold leading-tight">
                {useWelcomeVip
                  ? (isVipCustomer ? t('review.vipAutoDiscount') : t('review.welcomeBonus'))
                  : useMembership
                    ? t('review.memberAutoDiscount', { tier: bestDiscount?.tier_name })
                    : t('review.loyaltyAuto')}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {useWelcomeVip ? (
                  <><strong className="text-primary">{welcomeVipLabel}</strong> · −৳{welcomeVipDiscount.toFixed(2)}</>
                ) : useMembership ? (
                  <><strong className="text-primary">{bestDiscount?.tier_name}</strong> · −৳{memberOfferDiscount.toFixed(2)} ({bestPct}% off)</>
                ) : (
                  <><strong className="text-primary">{activeOffer?.title}</strong> · −৳{memberOfferDiscount.toFixed(2)} ({offerPct}% off)</>
                )}
              </p>
            </div>
          </div>
        )}
        {!loyaltySession && activeOffer?.success && subtotal >= (activeOffer.min_order_amount || 0) && (
          <div className="mb-4 rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-3 flex items-center gap-3">
            <Coins className="w-5 h-5 text-primary shrink-0" />
            <p className="text-xs leading-relaxed" dangerouslySetInnerHTML={{ __html: t('review.loyaltyHint', { percent: activeOffer.discount_percent }) }} />
          </div>
        )}

        {/* Coupon expiry reminder banner */}
        {expiringCoupon && expiryBannerDismissed !== expiringCoupon.id && (
          <div className="mb-4 rounded-2xl border-2 border-amber-400/60 bg-amber-50 dark:bg-amber-900/20 p-3 animate-in slide-in-from-top-2 fade-in duration-300">
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-amber-800 dark:text-amber-300 leading-snug">
                  ⏰ তোমার কুপন আজকে expire হবে!
                </p>
                <p className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                  <strong>{expiringCoupon.code}</strong> · {expiringCoupon.discount_percent}% ছাড়
                  {expiringCoupon.source === 'survey' ? ' (Survey Reward)' : expiringCoupon.source === 'spin' ? ' (Spin Prize)' : ' (Review Reward)'}
                </p>
                <button
                  onClick={() => {
                    const discount = Math.round(subtotal * expiringCoupon.discount_percent) / 100;
                    setRewardCoupon({ code: expiringCoupon.code, discount, source: expiringCoupon.source });
                    setExpiryBannerDismissed(expiringCoupon.id);
                  }}
                  className="mt-2 text-xs font-bold px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white transition-colors"
                >
                  এখনই Apply করো →
                </button>
              </div>
              <button
                onClick={() => setExpiryBannerDismissed(expiringCoupon.id)}
                className="p-1 rounded-full hover:bg-amber-200 dark:hover:bg-amber-800 transition-colors shrink-0"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              </button>
            </div>
          </div>
        )}

        <div className="mb-5">
          <label className="text-sm font-medium mb-1.5 block">{t('review.yourName')}</label>
          <input
            ref={nameInputRef}
            type="text"
            value={customerName}
            onChange={(e) => {
              setCustomerName(e.target.value);
              if (nameError && e.target.value.trim()) setNameError('');
            }}
            placeholder={t('review.enterNamePh')}
            aria-invalid={!!nameError}
            className={`w-full px-4 py-2.5 bg-card border rounded-xl text-sm focus:outline-none focus:ring-2 ${nameError ? 'border-destructive focus:ring-destructive/20' : 'border-border focus:ring-primary/30'}`}
          />
          {nameError && <p className="mt-1.5 text-xs text-destructive">{nameError}</p>}
          <PolicyAgreementNote action={t('review.policyOrder')} className="mt-1.5" />
        </div>

        <h2 className="font-bold text-base mb-3">{t('review.yourOrder')}</h2>
        {items.length === 0 ? (
          <div className="text-center py-10 px-4 bg-card rounded-2xl border border-dashed border-border">
            <p className="text-4xl mb-2">🛒</p>
            <p className="font-bold text-sm mb-1">{t('review.cartEmptyTitle')}</p>
            <p className="text-xs text-muted-foreground mb-4">{t('review.cartEmptyDesc')}</p>
            <Button onClick={() => navigate(`/r/${slug}/t/${tableNum}`)} variant="outline" className="gap-1">
              <ArrowLeft className="w-4 h-4" /> {t('review.backToMenu')}
            </Button>
          </div>
        ) : (
          <div className="space-y-3 mb-5">
            {items.map((item) => {
              const addonExtra = item.addons.reduce((s, a) => s + Number(a.extra_price || 0), 0);
              const lineUnit = Number(item.price) + addonExtra;
              return (
              <div key={item.cart_line_id} className="flex items-center gap-3 bg-card rounded-xl p-3 border border-border">
                {item.image && <img src={imgThumb(item.image)} alt={item.name} loading="lazy" className="w-14 h-14 rounded-lg object-cover" />}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">{item.name}</p>
                  {item.addons.length > 0 && (
                    <p className="text-[11px] text-muted-foreground truncate">
                      {item.addons.map((a) => a.name + (a.extra_price > 0 ? ` (+৳${a.extra_price})` : '')).join(', ')}
                    </p>
                  )}
                  {item.note && <p className="text-[11px] text-muted-foreground italic truncate">📝 {item.note}</p>}
                  <p className="text-primary font-bold text-sm">৳{lineUnit.toFixed(2)}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => updateQuantity(item.cart_line_id, item.quantity - 1)} className="bg-secondary rounded-full w-7 h-7 flex items-center justify-center">
                    {item.quantity === 1 ? <Trash2 className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                  </button>
                  <span className="text-sm font-bold w-5 text-center">{item.quantity}</span>
                  <button onClick={() => updateQuantity(item.cart_line_id, item.quantity + 1)} className="bg-primary text-primary-foreground rounded-full w-7 h-7 flex items-center justify-center">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              );
            })}
            {bogoApplied.map((b) => (
              <div key={`bogo-${b.rule_id}`} className="flex items-center gap-3 rounded-xl p-3 border-2 border-primary/40 bg-primary/5">
                {b.image && <img src={imgThumb(b.image)} alt={b.name} loading="lazy" className="w-14 h-14 rounded-lg object-cover" />}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate flex items-center gap-1"><Gift className="w-3.5 h-3.5 text-primary" /> {b.name}</p>
                  <p className="text-xs text-muted-foreground">{t('review.bogoAuto')} · ×{b.quantity}</p>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="font-bold text-primary text-sm">{b.discounted_price === 0 ? t('review.free') : `৳${b.discounted_price.toFixed(2)}`}</span>
                    <span className="text-[11px] text-muted-foreground line-through">৳{b.original_price.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {items.length > 0 && (
          <div className="bg-card rounded-xl p-4 border border-border">
            <h3 className="font-bold text-sm mb-3">{t('review.details')}</h3>
            <div className="space-y-1.5 text-sm">
              {items.map((i) => {
                const unit = Number(i.price) + i.addons.reduce((s, a) => s + Number(a.extra_price || 0), 0);
                return (
                <div key={i.cart_line_id} className="flex justify-between text-muted-foreground">
                  <span>{i.name} ×{i.quantity}</span>
                  <span>৳{(unit * i.quantity).toFixed(2)}</span>
                </div>
                );
              })}
              <div className="flex justify-between text-muted-foreground pt-1">
                <span>{t('review.subtotal')}</span><span>৳{subtotal.toFixed(2)}</span>
              </div>
              {bogoApplied.map((b) => (
                <div key={`bogo-line-${b.rule_id}`} className="flex justify-between text-muted-foreground">
                  <span>🎁 {b.name} ×{b.quantity} {b.discounted_price === 0 ? `(${t('review.free')})` : '(BOGO)'}</span>
                  <span>{b.discounted_price === 0 ? '৳0.00' : `৳${(b.discounted_price * b.quantity).toFixed(2)}`}</span>
                </div>
              ))}
              {bogoSavings > 0 && (
                <div className="flex justify-between text-primary font-semibold">
                  <span>{t('review.bogoSavings')}</span>
                  <span>−৳{bogoSavings.toFixed(2)}</span>
                </div>
              )}
              {finalAutoDiscount > 0 && (
                <div className="flex justify-between text-primary font-semibold">
                  <span>
                    {useWelcomeVip
                      ? welcomeVipLabel
                      : useMembership
                        ? `👑 ${bestDiscount?.tier_name} (${bestPct}%)`
                        : `🎁 ${activeOffer?.title} (${offerPct}%)`}
                  </span>
                  <span>−৳{finalAutoDiscount.toFixed(2)}</span>
                </div>
              )}
              {loyaltyDiscount > 0 && (
                <div className="flex justify-between text-primary font-semibold">
                  <span>{t('review.loyaltyPoints')}</span><span>−৳{loyaltyDiscount.toFixed(2)}</span>
                </div>
              )}
              {rewardDiscount > 0 && rewardCoupon && (
                <div className="flex justify-between text-primary font-semibold">
                  <span>🎁 {rewardCoupon.code}</span><span>−৳{rewardDiscount.toFixed(2)}</span>
                </div>
              )}
              <div className="border-t border-border pt-2 mt-2 flex justify-between font-bold text-foreground">
                <span>{t('review.totalLabel')}</span><span>৳{total.toFixed(2)}</span>
              </div>
            </div>
          </div>
        )}

        {items.length > 0 && restaurantId && (
          <IfFeature feature="loyalty_offers_feature" restaurantId={restaurantId}>
            <div className="mt-4">
              <RewardCouponInput
                restaurantId={restaurantId}
                phone={loyalty?.phone ?? loyaltySession?.phone ?? undefined}
                subtotal={subtotal}
                brandColor={restaurant?.primary_color || '#D6246E'}
                applied={rewardCoupon}
                onApply={setRewardCoupon}
                onClear={() => setRewardCoupon(null)}
              />
            </div>
          </IfFeature>
        )}

        {items.length > 0 && restaurantId && (
          <IfFeature feature="loyalty_program" restaurantId={restaurantId}>
            <div className="mt-4">
              <LoyaltyRedeem
                orderTotal={subtotal}
                brandColor={restaurant?.primary_color || '#D6246E'}
                applied={loyalty}
                onApplied={setLoyalty}
                onClear={() => setLoyalty(null)}
              />
            </div>
          </IfFeature>
        )}

        {/* Tip selector */}
        {items.length > 0 && restaurant && (
          <IfFeature feature="tips_collection" restaurantId={restaurant.id}>
            <div className="mt-4">
              <TipSelector
                restaurantId={restaurant.id}
                brandColor={restaurant?.primary_color || '#D6246E'}
                onChange={setTip}
              />
            </div>
          </IfFeature>
        )}

        {!online && (
          <div className="mt-3 p-3 rounded-xl bg-amber-100 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
            <WifiOff className="w-4 h-4" />
            {t('review.offlineNotice')}
          </div>
        )}

        {/* Checkout upsell — smart rules first, then hot-deal fallback */}
        {items.length > 0 && restaurantId && (() => {
          // Smart suggestions adapted to common shape
          const smart = smartSuggestions.map((s) => ({
            kind: 'smart' as const,
            id: s.suggested_item_id,
            name: s.name,
            image: s.image,
            price: Number(s.final_price),
            originalPrice: Number(s.original_price),
            discount: s.discount_percent,
            raw: s,
          }));
          const seen = new Set(smart.map((s) => s.id));
          const fallback = suggestions
            .filter((s) => !seen.has(s.id))
            .map((s) => ({
              kind: 'fallback' as const,
              id: s.id,
              name: s.name,
              image: s.image,
              price: Number(s.price),
              originalPrice: Number(s.price),
              discount: 0,
              raw: s,
            }));
          const merged = [...smart, ...fallback].slice(0, 3);
          if (merged.length === 0) return null;
          return (
            <IfFeature feature="upsell" restaurantId={restaurantId}>
              <div className="mt-5 bg-gradient-to-br from-primary/5 to-primary/10 rounded-2xl p-4 border border-primary/20">
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <h3 className="font-bold text-sm">{t('review.addExtra')}</h3>
                </div>
                <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                  {merged.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        if (m.kind === 'smart') {
                          handleUpsellAdd(m.raw);
                        } else {
                          addItem(m.raw);
                          toast({ title: t('review.addedToast'), description: m.name });
                        }
                      }}
                      className="relative min-w-[140px] bg-card rounded-xl p-2.5 border border-border text-left active:scale-95 transition"
                    >
                      {m.discount > 0 && (
                        <span className="absolute top-1 right-1 z-10 bg-primary text-primary-foreground text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                          -{m.discount}%
                        </span>
                      )}
                      {m.image && <img src={imgCard(m.image)} alt={m.name} loading="lazy" className="w-full h-20 rounded-lg object-cover mb-1.5" />}
                      <p className="font-semibold text-xs truncate">{m.name}</p>
                      <div className="flex items-center justify-between mt-1">
                        <span className="flex items-baseline gap-1">
                          <span className="font-bold text-primary text-xs">৳{m.price.toFixed(2)}</span>
                          {m.discount > 0 && m.originalPrice > m.price && (
                            <span className="text-[10px] text-muted-foreground line-through">৳{m.originalPrice.toFixed(2)}</span>
                          )}
                        </span>
                        <span className="bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center"><Plus className="w-3 h-3" /></span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </IfFeature>
          );
        })()}

      </div>

      {items.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-20">
          <div className="max-w-md mx-auto px-4 pb-4 pt-2 bg-gradient-to-t from-background via-background to-transparent">
            <Button onClick={handlePlaceOrderClick} disabled={submitting} className="w-full h-14 rounded-2xl text-base font-bold shadow-lg shadow-primary/30">
              {submitting ? t('review.placing') : t('review.placeOrder')}
            </Button>
          </div>
        </div>
      )}

      <UpsellModal
        open={showUpsellModal}
        suggestions={smartSuggestions}
        brandColor={restaurant?.primary_color || '#D6246E'}
        onAdd={handleUpsellAdd}
        onSkip={() => { setShowUpsellModal(false); placeOrder(); }}
      />

      <Dialog open={showSpinPrompt} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl">
              {t('review.orderPlacedTitle')}
            </DialogTitle>
            <DialogDescription className="text-left" asChild>
              <span dangerouslySetInnerHTML={{ __html: t('review.kitchenSent', { table: tableNum }) }} />
            </DialogDescription>
          </DialogHeader>

          {/* Primary forward path: Track order */}
          <Button
            onClick={() => {
              setShowSpinPrompt(false);
              if (placedOrderId && slug) navigate(`/r/${slug}/order/${placedOrderId}`);
              else setShowHistory(true);
            }}
            className="w-full h-12 rounded-xl text-base font-bold"
          >
            {t('review.trackOrder')}
          </Button>

          {/* Receipt */}
          {invoiceData && (
            <Button
              onClick={openInvoice}
              variant="outline"
              className="w-full h-11 rounded-xl text-sm font-semibold"
            >
              {t('review.viewReceipt')}
            </Button>
          )}

          {/* Optional spin + WhatsApp opt-in — number goes to admin only, owner cannot see */}
          {restaurantId && (
            <IfFeature feature="spin" restaurantId={restaurantId}>
              <div className="mt-2 pt-3 border-t border-border space-y-2">
                <p className="text-xs font-semibold text-foreground flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-primary" /> {t('review.whatsappPrompt')}
                </p>
                <p className="text-[10px] text-muted-foreground leading-snug">
                  {t('review.whatsappPrivacy')}
                </p>
                <input
                  type="tel" inputMode="numeric" placeholder={t('review.whatsappPh')}
                  value={spinPhone} onChange={(e) => setSpinPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-muted rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                <div className="flex gap-2">
                  <Button variant="outline" onClick={skipSpin} disabled={spinning} className="flex-1 h-10 text-xs">
                    {spinning ? '...' : t('review.skipSpin')}
                  </Button>
                  <Button onClick={startSpin} disabled={spinning} className="flex-1 h-10 text-xs">
                    {spinning ? t('review.spinning') : t('review.spinNow')}
                  </Button>
                </div>
                <PolicyAgreementNote action={t('review.policyWa')} className="text-center" />
              </div>
            </IfFeature>
          )}
        </DialogContent>
      </Dialog>

      {restaurantId && showHistory && (
        <Suspense fallback={null}>
          <CustomerHistorySheet
            open={showHistory}
            onClose={() => {
              setShowHistory(false);
              navigate(`/r/${slug}/t/${tableNum}`);
            }}
            restaurantId={restaurantId}
            brandColor={restaurant?.primary_color || '#D6246E'}
            restaurantName={restaurant?.name}
            restaurantLogo={restaurant?.logo_url}
            restaurantTagline={restaurant?.tagline}
            onWriteReview={() => { /* already on review screen */ }}
          />
        </Suspense>
      )}

      {invoiceData && restaurant && showInvoice && (
        <Suspense fallback={null}>
          <InvoiceModal
            open={showInvoice}
            onClose={() => {
              setShowInvoice(false);
              setPendingInvoiceOpen(false);
              if (placedOrderId) setShowSpinPrompt(true);
            }}
            orderId={invoiceData.orderId}
            customerName={invoiceData.customerName}
            customerPhone={invoiceData.customerPhone}
            tableNumber={Number(tableNum)}
            items={invoiceData.items}
            total={invoiceData.total}
            loyaltyDiscount={invoiceData.loyaltyDiscount}
            loyaltyOfferDiscount={invoiceData.loyaltyOfferDiscount}
            loyaltyPointsRedeemed={invoiceData.loyaltyPointsRedeemed}
            tipAmount={invoiceData.tipAmount}
            paymentMethod={invoiceData.paymentMethod}
            orderType={invoiceData.orderType}
            restaurantName={restaurant.name}
            restaurantLogo={restaurant.logo_url}
            restaurantTagline={restaurant.tagline}
            brandColor={restaurant.primary_color || '#D6246E'}
            appName={appSettings?.app_name || 'Flavor!'}
            appTagline={appSettings?.app_tagline || 'Smart QR Ordering'}
            appLink={appSettings?.app_link}
            restaurantAddress={(restaurant as { address?: string | null }).address}
            restaurantPhone={(restaurant as { phone?: string | null }).phone}
            restaurantVatNumber={(restaurant as { vat_number?: string | null }).vat_number}
          />
        </Suspense>
      )}
    </div>
  );
};

export default CustomerReview;
