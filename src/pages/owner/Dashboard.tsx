import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from 'recharts';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useRestaurantCredits } from '@/hooks/useRestaurantCredits';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ListOrdered, UtensilsCrossed, QrCode, DollarSign, Wallet, AlertTriangle, Sparkles, Trophy, Crown, Heart, MessageSquare, ChevronDown, ChevronUp, Receipt } from 'lucide-react';
import { Link } from 'react-router-dom';
import { WaiterCallsBanner } from '@/components/WaiterCallsBanner';
import { AIInsightsCard } from '@/components/AIInsightsCard';
import { DailyReportAlert } from '@/components/owner/DailyReportAlert';
import { MusicVoteTicker } from '@/components/owner/MusicVoteTicker';
import { unlockVoice } from '@/lib/banglaVoice';
import { maskPhone } from '@/lib/phoneMask';
import { useOwnerMembershipStats } from '@/hooks/useMemberships';
import { useStaffTipWallets } from '@/hooks/useStaffTips';
import { DashboardSkeleton } from '@/components/ui/skeletons';
import { WorkflowHealthCard } from '@/components/owner/WorkflowHealthCard';
import { EnablePushButton } from '@/components/owner/EnablePushButton';
import { NewOrderNotifier } from '@/components/owner/NewOrderNotifier';
import OrderMessageNotifier from '@/components/owner/OrderMessageNotifier';
import ChatFloatingButton from '@/components/owner/ChatFloatingButton';

import { PendingOrdersAlert } from '@/components/owner/PendingOrdersAlert';
import { PendingReservationsAlert } from '@/components/owner/PendingReservationsAlert';
import { BookingsSummaryCard } from '@/components/owner/BookingsSummaryCard';
import { useAutoRefresh } from '@/hooks/useAutoRefresh';

import { useRealtimeOrders } from '@/hooks/useRealtimeOrders';
import { NewReservationNotifier } from '@/components/owner/NewReservationNotifier';
import { usePlatformSettings } from '@/hooks/useRestaurantCredits';
import { OnlineOrdersPanel } from '@/components/owner/OnlineOrdersPanel';
import { OnlineOrderNotifier } from '@/components/owner/OnlineOrderNotifier';
import { useOwnerCodBalance, useOwnerSettlementRequests } from '@/hooks/useOwnerSettlement';

import { RiderEventsListener } from '@/components/owner/RiderEventsListener';


import { downloadMonthRevenuePDF } from '@/lib/revenuePdf';

const OwnerDashboard = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: restaurant, isLoading } = useOwnerRestaurant();

  const refreshDashboardData = () => {
    qc.invalidateQueries({ queryKey: ['owner-stats', restaurant?.id] });
    qc.invalidateQueries({ queryKey: ['dashboard-low-reviews', restaurant?.id] });
    qc.invalidateQueries({ queryKey: ['dashboard-spin-winners', restaurant?.id] });
    qc.invalidateQueries({ queryKey: ['orders', restaurant?.id] });
    void qc.refetchQueries({ queryKey: ['owner-stats', restaurant?.id], type: 'active' });
    void qc.refetchQueries({ queryKey: ['dashboard-low-reviews', restaurant?.id], type: 'active' });
    void qc.refetchQueries({ queryKey: ['dashboard-spin-winners', restaurant?.id], type: 'active' });
    void qc.refetchQueries({ queryKey: ['orders', restaurant?.id], type: 'active' });
  };

  // Auto-refresh every 3 minutes while tab is visible (silent, no badge shown)
  useAutoRefresh({
    intervalMs: 3 * 60 * 1000,
    enabled: !!restaurant?.id,
    onRefresh: refreshDashboardData,
  });

  useRealtimeOrders(restaurant?.id, {
    onNewOrder: () => {
      refreshDashboardData();
      setTimeout(refreshDashboardData, 1200);
    },
  });

  // Phase 1b: pos_sales realtime removed — owner-stats already polls every 30s,
  // and useAutoRefresh + orders realtime cover near-instant POS visibility.

  const { data: credits } = useRestaurantCredits(restaurant?.id);
  const { data: memberStats } = useOwnerMembershipStats(restaurant?.id);
  const { data: tipWallets = [] } = useStaffTipWallets(restaurant?.id);
  const [moreOpen, setMoreOpen] = useState(false);

  const lowReviewThreshold = Math.max(1, Math.min(4, Number((restaurant as { google_review_threshold?: number | null } | null)?.google_review_threshold ?? 5) - 1));

  // Unseen low-rating reviews — red alert
  const { data: lowReviews = [] } = useQuery({
    queryKey: ['dashboard-low-reviews', restaurant?.id],
    enabled: !!restaurant,
    queryFn: async () => {
      const { data } = await supabase
        .from('customer_reviews')
        .select('id, rating, comment, created_at, orders(table_number)')
        .eq('restaurant_id', restaurant!.id)
        .lt('rating', Number((restaurant as { google_review_threshold?: number | null } | null)?.google_review_threshold ?? 5))
        .eq('owner_seen', false)
        .order('created_at', { ascending: false })
        .limit(5);
      return data || [];
    },
    refetchInterval: 30000,
  });

  const totalTipBalance = tipWallets.reduce((s, w) => s + Number(w.balance), 0);
  const totalTipEarned = tipWallets.reduce((s, w) => s + Number(w.total_earned), 0);

  const { data: rawData } = useQuery({
    queryKey: ['owner-stats', restaurant?.id],
    enabled: !!restaurant,
    refetchInterval: 30_000,
    queryFn: async () => {
      const [ordersRes, onlineRes, menuRes, tablesRes] = await Promise.all([
        supabase.from('orders').select('id, total, status, platform_fee, created_at, source').eq('restaurant_id', restaurant!.id),
        supabase.from('online_orders').select('id,total,status,platform_fee,created_at').eq('restaurant_id', restaurant!.id),
        supabase.from('menu_items').select('id', { count: 'exact', head: true }).eq('restaurant_id', restaurant!.id),
        supabase.from('restaurant_tables').select('id', { count: 'exact', head: true }).eq('restaurant_id', restaurant!.id),
      ]);
      return {
        orders: (ordersRes.data || []) as Array<{ id: string; total: number; status: string; platform_fee: number; created_at: string; source?: string }>,
        onlineOrders: (onlineRes.data || []) as Array<{ id: string; total: number; status: string; platform_fee: number; created_at: string }>,
        menuCount: menuRes.count || 0,
        tableCount: tablesRes.count || 0,
      };
    },
  });

  // Month + status filters for Revenue card & trend chart
  const currentMonthStr = useMemo(() => {
    const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, []);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthStr);
  type StatusFilter = 'all' | 'completed' | 'processing' | 'cancelled';
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const COMPLETED = new Set(['paid', 'served', 'delivered', 'picked_up', 'completed']);
  const PROCESSING = new Set(['pending', 'preparing', 'confirmed', 'ready', 'cooking']);
  const matchStatus = (s: string) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'cancelled') return s === 'cancelled';
    if (statusFilter === 'completed') return COMPLETED.has(s);
    if (statusFilter === 'processing') return PROCESSING.has(s);
    return true;
  };

  const stats = useMemo(() => {
    const orders = rawData?.orders || [];
    const onlineOrders = rawData?.onlineOrders || [];
    const [yy, mm] = selectedMonth.split('-').map(Number);
    const monthStart = new Date(yy, (mm || 1) - 1, 1, 0, 0, 0, 0);
    const monthEnd = new Date(yy, (mm || 1), 1, 0, 0, 0, 0);
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);

    // ⚠️ Sales হিসাবে cancelled কখনো count হবে না (এর জন্য আলাদা "বাতিল" tab আছে)
    const notCancelled = (o: { status: string }) => o.status !== 'cancelled';

    const inMonth = (iso: string) => { const d = new Date(iso); return d >= monthStart && d < monthEnd; };
    // Filtered (status tab) — used by trend/breakdown blocks that respect the UI filter
    const monthOrders = orders.filter((o) => inMonth(o.created_at) && matchStatus(o.status));
    const monthOnline = onlineOrders.filter((o) => inMonth(o.created_at) && matchStatus(o.status));
    // Sales totals — always exclude cancelled, regardless of the UI status tab
    const monthSalesOrders = orders.filter((o) => inMonth(o.created_at) && notCancelled(o));
    const monthSalesOnline = onlineOrders.filter((o) => inMonth(o.created_at) && notCancelled(o));
    const monthPosSales = monthSalesOrders.filter((o) => o.source === 'pos');
    const monthQrSales  = monthSalesOrders.filter((o) => o.source !== 'pos');
    // Trend chart still respects the status filter so users can inspect cancellations
    const monthPos = monthOrders.filter((o) => o.source === 'pos');
    const monthQr  = monthOrders.filter((o) => o.source !== 'pos');

    // Lifetime — sales only (cancelled excluded everywhere)
    const ordersActive = orders.filter(notCancelled);
    const posOrders = ordersActive.filter((o) => o.source === 'pos');
    const qrOrders  = ordersActive.filter((o) => o.source !== 'pos');
    const onlineActiveAll = onlineOrders.filter(notCancelled);

    const todayPosQr = ordersActive.filter((o) => new Date(o.created_at) >= todayStart);
    const todayPos = todayPosQr.filter((o) => o.source === 'pos');
    const todayQr  = todayPosQr.filter((o) => o.source !== 'pos');
    const todayOnline = onlineActiveAll.filter((o) => new Date(o.created_at) >= todayStart);
    const onlinePending = onlineOrders.filter((o) => ['pending', 'confirmed', 'preparing', 'ready', 'picked_up'].includes(o.status)).length;

    const sum = (arr: Array<{ total: number }>) => arr.reduce((s, o) => s + Number(o.total), 0);
    const monthLabel = monthStart.toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' });

    // Daily trend within selected month (respects status filter for inspection)
    const daysInMonth = new Date(yy, (mm || 1), 0).getDate();
    const trend = Array.from({ length: daysInMonth }, (_, i) => ({
      day: String(i + 1),
      POS: 0, QR: 0, Online: 0,
    }));
    monthPos.forEach((o) => { trend[new Date(o.created_at).getDate() - 1].POS += Number(o.total); });
    monthQr.forEach((o) => { trend[new Date(o.created_at).getDate() - 1].QR += Number(o.total); });
    monthOnline.forEach((o) => { trend[new Date(o.created_at).getDate() - 1].Online += Number(o.total); });

    return {
      totalOrders: ordersActive.length + onlineActiveAll.length,
      revenue: sum(ordersActive) + sum(onlineActiveAll),
      monthLabel,
      monthRevenue: sum(monthPosSales) + sum(monthQrSales) + sum(monthSalesOnline),
      monthPosRevenue: sum(monthPosSales), monthPosCount: monthPosSales.length,
      monthQrRevenue: sum(monthQrSales),   monthQrCount: monthQrSales.length,
      monthOnlineRevenue: sum(monthSalesOnline), monthOnlineCount: monthSalesOnline.length,
      monthCount: monthPosSales.length + monthQrSales.length + monthSalesOnline.length,
      posRevenue: sum(posOrders), posCount: posOrders.length,
      qrRevenue: sum(qrOrders),   qrCount: qrOrders.length,
      onlineRevenue: sum(onlineActiveAll), onlineCount: onlineActiveAll.length,
      todayPosRevenue: sum(todayPos), todayPosCount: todayPos.length,
      todayQrRevenue: sum(todayQr),   todayQrCount: todayQr.length,
      todayOnlineRevenue: sum(todayOnline), todayOnlineCount: todayOnline.length,
      todayRevenue: sum(todayPos) + sum(todayQr) + sum(todayOnline),
      todayCount: todayPos.length + todayQr.length + todayOnline.length,
      feeThisMonth: monthSalesOrders.reduce((s, o) => s + Number(o.platform_fee || 0), 0) + monthSalesOnline.reduce((s, o) => s + Number(o.platform_fee || 0), 0),
      pending: orders.filter((o) => o.status === 'pending' || o.status === 'preparing').length + onlinePending,
      menuCount: rawData?.menuCount || 0,
      tableCount: rawData?.tableCount || 0,
      trend,
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawData, selectedMonth, statusFilter]);

  // Recent spin winners with table number (joined via order_id)
  const { data: recentWinners = [] } = useQuery({
    queryKey: ['dashboard-spin-winners', restaurant?.id],
    enabled: !!restaurant,
    queryFn: async () => {
      const { data } = await supabase
        .from('spin_results')
        .select('id, prize_label, status, customer_phone, created_at, order_id, orders(table_number)')
        .eq('restaurant_id', restaurant!.id)
        .in('status', ['won', 'pending_verify', 'verified', 'redeemed'])
        .order('created_at', { ascending: false })
        .limit(100);
      return data || [];
    },
  });
  const [winnersVisible, setWinnersVisible] = useState(10);

  const totalWinners = recentWinners.length;

  const { data: platformSettings } = usePlatformSettings();
  const { data: codBalance } = useOwnerCodBalance();
  const { data: settlementRequests = [] } = useOwnerSettlementRequests();
  const pendingSettlements = (settlementRequests as any[]).filter((r) => r.status === 'pending').length;

  useEffect(() => {
    const handler = () => unlockVoice();
    window.addEventListener('click', handler, { once: true });
    return () => window.removeEventListener('click', handler);
  }, []);

  if (isLoading) return <DashboardSkeleton />;
  if (!restaurant) return <div className="p-6">{t('owner.noRestaurant')}</div>;

  // Priority alert: only one banner at a time to reduce dashboard noise
  const creditEmpty = credits && Number(credits.balance) <= 0;
  const showLowReview = !creditEmpty && lowReviews.length > 0;

  const billingMode = (restaurant as { billing_mode?: string } | null)?.billing_mode === 'subscription' ? 'subscription' : 'credit';
  const restaurantPct = (restaurant as { platform_fee_percent?: number | null } | null)?.platform_fee_percent;
  const feePct = restaurantPct ?? Number(platformSettings?.fee_percent ?? 3);

  return (
    <div className="p-4 md:p-6 max-w-5xl">
      <NewReservationNotifier restaurantId={restaurant.id} viewHref="/owner/bookings" />
      <div className="mb-5">
        <h2 className="text-2xl font-extrabold">{t('owner.welcome')}, {restaurant.name}!</h2>
        <p className="text-xs text-muted-foreground">
          {t('owner.slug')}: <span className="font-mono">{restaurant.slug}</span>
        </p>
        <div className="mt-1 flex items-center gap-2 flex-wrap">
          {billingMode === 'subscription' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-500/15 text-green-700 dark:text-green-400 text-[10px] font-bold">
              ✓ Subscription · ফ্রি অর্ডার
            </span>
          )}
        </div>
      </div>

      <EnablePushButton restaurantId={restaurant.id} />
      <WorkflowHealthCard restaurantId={restaurant.id} />

      {/* Single-priority alert: credit > low-review > waiter > daily report */}
      {creditEmpty ? (
        <Card className="p-3 mb-4 border-destructive bg-destructive/10 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-destructive shrink-0" />
          <div className="flex-1">
            <p className="font-bold text-destructive text-sm">{t('owner.creditEmpty')}</p>
            <p className="text-xs text-muted-foreground">{t('owner.creditEmptyDesc')}</p>
          </div>
          <Link to="/owner/credits" className="bg-destructive text-destructive-foreground px-3 py-1.5 rounded-lg text-xs font-bold">{t('owner.loadCredits')}</Link>
        </Card>
      ) : showLowReview ? (
        <Card className="p-4 mb-4 border-destructive bg-destructive/10 animate-in fade-in">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-destructive shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-destructive flex items-center gap-2">
                ⚠️ {t('owner.newBadReviews', { count: lowReviews.length })}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t('owner.badReviewDesc', { star: lowReviewThreshold })}
              </p>
              <div className="space-y-1 mt-2">
                {lowReviews.slice(0, 3).map((r: any) => (
                  <div key={r.id} className="text-xs bg-background/60 rounded p-2">
                    <span className="font-bold text-destructive">{r.rating}★</span>
                    {r.orders?.table_number && <span className="text-muted-foreground"> · {t('owner.table')} {r.orders.table_number}</span>}
                    {r.comment && <p className="mt-0.5 text-foreground/80 line-clamp-1">"{r.comment}"</p>}
                  </div>
                ))}
              </div>
              <Link to="/owner/reviews" className="inline-flex items-center gap-1 text-xs font-bold text-destructive mt-2 hover:underline">
                <MessageSquare className="w-3 h-3" /> {t('owner.viewAllReviews')} →
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <>
          <NewOrderNotifier restaurantId={restaurant.id} viewHref="/owner/orders" />
          {/* OnlineOrderNotifier mounted globally in OwnerLayout */}
          <OrderMessageNotifier restaurantId={restaurant.id} viewHref="/owner/online" />
          <PendingOrdersAlert restaurantId={restaurant.id} />
          <PendingReservationsAlert restaurantId={restaurant.id} />
          <WaiterCallsBanner restaurantId={restaurant.id} announce />
          <DailyReportAlert restaurantId={restaurant.id} />
          <MusicVoteTicker restaurantId={restaurant.id} />
        </>
      )}

      <RiderEventsListener restaurantId={restaurant.id} />

      <OnlineOrdersPanel restaurantId={restaurant.id} mode="dashboard" />

      {/* ── 5 summary cards — horizontal scroll on mobile, 5-col grid on desktop ── */}
      <div className="overflow-x-auto pb-1 mb-3 -mx-4 px-4 md:mx-0 md:px-0">
        <div className="grid gap-2.5 min-w-[900px] md:min-w-0" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>

          {/* 1. Reservations & Takeaway */}
          <BookingsSummaryCard restaurantId={restaurant.id} className="block h-full" />

          {/* 2. COD Settlement */}
          <Link to="/owner/finance?tab=settlement" className="block h-full">
            <Card className="p-3 border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-transparent hover:shadow-md transition h-full flex flex-col justify-between">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] text-muted-foreground leading-tight">💵 COD Settlement</p>
                  <p className="text-sm font-extrabold truncate text-emerald-700 dark:text-emerald-400">
                    ৳{(codBalance?.available ?? 0).toFixed(0)}
                    <span className="text-[10px] text-muted-foreground font-medium ml-1">avail.</span>
                  </p>
                </div>
                {pendingSettlements > 0 && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-400 shrink-0">
                    {pendingSettlements}p
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1 text-center">
                <div className="bg-background/60 rounded-lg p-1.5">
                  <p className="text-[9px] text-muted-foreground">মোট</p>
                  <p className="text-xs font-bold">৳{(codBalance?.total_cod_collected ?? 0).toFixed(0)}</p>
                </div>
                <div className="bg-background/60 rounded-lg p-1.5">
                  <p className="text-[9px] text-muted-foreground">Pending</p>
                  <p className="text-xs font-bold text-amber-600">৳{(codBalance?.pending_settlement ?? 0).toFixed(0)}</p>
                </div>
                <div className="bg-background/60 rounded-lg p-1.5">
                  <p className="text-[9px] text-muted-foreground">Paid</p>
                  <p className="text-xs font-bold text-green-600">৳{(codBalance?.paid_settlement ?? 0).toFixed(0)}</p>
                </div>
              </div>
            </Card>
          </Link>

          {/* 3. POS Counter Sales */}
          <Link to="/owner/pos" className="block h-full">
            <Card className="p-3 border-primary/30 bg-gradient-to-br from-primary/5 to-transparent hover:shadow-md transition h-full flex flex-col justify-between">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                  <Receipt className="w-4 h-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] text-muted-foreground leading-tight">🧾 Counter POS</p>
                  <p className="text-sm font-extrabold truncate">৳{(stats?.posRevenue ?? 0).toFixed(0)}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1 text-center">
                <div className="bg-background/60 rounded-lg p-1.5">
                  <p className="text-[9px] text-muted-foreground">POS</p>
                  <p className="text-xs font-bold">{stats?.posCount ?? 0} টি</p>
                </div>
                <div className="bg-background/60 rounded-lg p-1.5">
                  <p className="text-[9px] text-muted-foreground">QR</p>
                  <p className="text-xs font-bold">৳{(stats?.qrRevenue ?? 0).toFixed(0)}</p>
                </div>
              </div>
            </Card>
          </Link>

          {/* 4. আজকের মোট সেল */}
          <Card className="p-3 border-green-500/30 bg-gradient-to-br from-green-500/10 to-transparent flex flex-col justify-between">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-xl bg-green-500/15 flex items-center justify-center shrink-0">
                <span className="text-sm">📅</span>
              </div>
              <p className="text-[10px] text-muted-foreground leading-tight">আজকের মোট সেল</p>
            </div>
            <div>
              <p className="text-xl font-extrabold text-green-700 dark:text-green-400 truncate">৳{(stats?.todayRevenue ?? 0).toFixed(0)}</p>
              <p className="text-[10px] text-muted-foreground">{stats?.todayCount ?? 0} টি অর্ডার</p>
            </div>
            <div className="flex flex-col gap-0.5 mt-1">
              <span className="text-[9px] text-muted-foreground font-mono flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-400 shrink-0" />POS ৳{(stats?.todayPosRevenue ?? 0).toFixed(0)} ({stats?.todayPosCount ?? 0})
              </span>
              <span className="text-[9px] text-muted-foreground font-mono flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />QR ৳{(stats?.todayQrRevenue ?? 0).toFixed(0)} ({stats?.todayQrCount ?? 0})
              </span>
              <span className="text-[9px] text-muted-foreground font-mono flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />Online ৳{(stats?.todayOnlineRevenue ?? 0).toFixed(0)} ({stats?.todayOnlineCount ?? 0})
              </span>
            </div>
          </Card>

          {/* 5. আজকের অনলাইন/ডেলিভারি সেল */}
          <Link to="/owner/online" className="block h-full">
            <Card className="p-3 border-blue-500/30 bg-gradient-to-br from-blue-500/10 to-transparent hover:shadow-md transition h-full flex flex-col justify-between">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-xl bg-blue-500/15 flex items-center justify-center shrink-0">
                  <span className="text-sm">🛵</span>
                </div>
                <p className="text-[10px] text-muted-foreground leading-tight">আজকের অনলাইন/ডেলিভারি</p>
              </div>
              <div>
                <p className="text-xl font-extrabold text-blue-700 dark:text-blue-400 truncate">
                  ৳{(stats?.todayOnlineRevenue ?? 0).toFixed(0)}
                  <span className="text-xs text-muted-foreground font-medium ml-1">· {stats?.todayOnlineCount ?? 0} টি</span>
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5 truncate">মোট: ৳{(stats?.onlineRevenue ?? 0).toFixed(0)} · {stats?.onlineCount ?? 0} টি</p>
              </div>
            </Card>
          </Link>

        </div>
      </div>

      {/* 4 main KPIs — uniform height */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <Card className="p-4 flex flex-col justify-between min-h-[140px] hidden md:flex">
          <ListOrdered className="w-5 h-5 text-primary mb-2" />
          <div>
            <p className="text-xs text-muted-foreground truncate">{t('owner.totalOrders')}</p>
            <p className="text-2xl font-bold truncate">{stats?.totalOrders ?? 0}</p>
            {/* Desktop: inline breakdown */}
            <div className="hidden md:block text-[10px] text-muted-foreground mt-0.5 font-mono truncate">
              POS {stats?.posCount ?? 0} + QR {stats?.qrCount ?? 0} + Online {stats?.onlineCount ?? 0}
            </div>
          </div>
        </Card>
        <Card className="p-4 flex flex-col justify-between min-h-[140px] relative col-span-2 md:col-span-1">
          <div className="flex items-start justify-between gap-2">
            <DollarSign className="w-5 h-5 text-primary mb-2" />
            <button
              type="button"
              onClick={(e) => { e.preventDefault(); downloadMonthRevenuePDF(stats, restaurant?.name); }}
              className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-semibold hover:bg-primary/20"
              title="বাছাইকৃত মাসের সেল PDF এক্সপোর্ট"
            >
              ⬇ PDF
            </button>
          </div>
          <div>
            <p className="text-xs text-muted-foreground truncate">এই মাসের সেল ({stats?.monthLabel || '—'})</p>
            <p className="text-2xl font-bold truncate">৳{(stats?.monthRevenue ?? 0).toFixed(0)}</p>
            {/* Desktop: inline | Mobile: stacked */}
            <p className="hidden md:block text-[10px] text-muted-foreground mt-0.5 font-mono truncate">
              POS ৳{(stats?.monthPosRevenue ?? 0).toFixed(0)} + QR ৳{(stats?.monthQrRevenue ?? 0).toFixed(0)} + অন ৳{(stats?.monthOnlineRevenue ?? 0).toFixed(0)}
            </p>
            <div className="md:hidden flex flex-col gap-0.5 mt-1">
              <span className="text-[10px] text-muted-foreground font-mono inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-orange-400" /> POS <span className="font-bold text-foreground">৳{(stats?.monthPosRevenue ?? 0).toFixed(0)}</span>
              </span>
              <span className="text-[10px] text-muted-foreground font-mono inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-primary" /> QR <span className="font-bold text-foreground">৳{(stats?.monthQrRevenue ?? 0).toFixed(0)}</span>
              </span>
              <span className="text-[10px] text-muted-foreground font-mono inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400" /> অন <span className="font-bold text-foreground">৳{(stats?.monthOnlineRevenue ?? 0).toFixed(0)}</span>
              </span>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 items-center">
            <input
              type="month"
              value={selectedMonth}
              max={currentMonthStr}
              onChange={(e) => setSelectedMonth(e.target.value || currentMonthStr)}
              className="text-[10px] px-1.5 py-1 rounded border bg-background"
            />
            <div className="flex gap-0.5 flex-wrap">
              {(['all','completed','processing','cancelled'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${statusFilter === s ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}
                >
                  {s === 'all' ? 'সব' : s === 'completed' ? 'সম্পন্ন' : s === 'processing' ? 'প্রসেসিং' : 'বাতিল'}
                </button>
              ))}
            </div>
          </div>
        </Card>
        <Card className="p-4 flex flex-col justify-between min-h-[140px] border-primary/30">
          <ListOrdered className="w-5 h-5 text-primary mb-2" />
          <div>
            <p className="text-xs text-muted-foreground truncate">{t('owner.pendingCooking')}</p>
            <p className="text-2xl font-bold truncate">{stats?.pending ?? 0}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5 truncate">চলমান অর্ডার</p>
          </div>
        </Card>
        <Link to="/owner/credits" className="h-full">
          <Card className={`p-4 flex flex-col justify-between min-h-[140px] h-full hover:shadow-md transition ${credits && Number(credits.balance) < 0 ? 'border-destructive' : ''}`}>
            <Wallet className={`w-5 h-5 mb-2 ${credits && Number(credits.balance) < 0 ? 'text-destructive' : 'text-primary'}`} />
            <div>
              <p className="text-xs text-muted-foreground truncate">{t('owner.creditBalance')}</p>
              <p className={`text-2xl font-bold truncate ${credits && Number(credits.balance) < 0 ? 'text-destructive' : ''}`}>৳{Number(credits?.balance ?? 0).toFixed(0)}</p>
              <p className="text-[10px] text-muted-foreground mt-0.5 truncate">প্ল্যাটফর্ম ফি</p>
            </div>
          </Card>
        </Link>
      </div>

      {/* Monthly trend chart — POS vs QR vs Online */}
      <Card className="p-4 mb-3">
        <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
          <div>
            <h3 className="font-bold text-sm">📊 মাসিক ট্রেন্ড — POS / QR / অনলাইন</h3>
            <p className="text-[10px] text-muted-foreground">{stats?.monthLabel || '—'} · {statusFilter === 'all' ? 'সব স্ট্যাটাস' : statusFilter === 'completed' ? 'সম্পন্ন' : statusFilter === 'processing' ? 'প্রসেসিং' : 'বাতিল'}</p>
          </div>
        </div>
        <div className="w-full h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats?.trend || []} margin={{ top: 5, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
              <XAxis dataKey="day" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip formatter={(v: number) => `৳${Number(v).toFixed(0)}`} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="POS" stackId="a" fill="hsl(var(--primary))" />
              <Bar dataKey="QR" stackId="a" fill="hsl(217 91% 60%)" />
              <Bar dataKey="Online" stackId="a" fill="hsl(142 71% 45%)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Button
        variant="ghost"
        size="sm"
        onClick={() => setMoreOpen((v) => !v)}
        className="mb-3 text-xs text-muted-foreground gap-1"
      >
        {moreOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        {moreOpen ? t('owner.showLess') : t('owner.showMoreStats')}
      </Button>

      {moreOpen && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <Card className="p-4 min-h-[110px]">
            <DollarSign className="w-5 h-5 text-muted-foreground mb-2" />
            <p className="text-xs text-muted-foreground truncate">{t('owner.feeThisMonth')}</p>
            <p className="text-2xl font-bold truncate">৳{stats?.feeThisMonth.toFixed(0) ?? 0}</p>
          </Card>
          <Card className="p-4 min-h-[110px]">
            <UtensilsCrossed className="w-5 h-5 text-primary mb-2" />
            <p className="text-xs text-muted-foreground truncate">{t('owner.menuItems')}</p>
            <p className="text-2xl font-bold truncate">{stats?.menuCount ?? 0}</p>
          </Card>
          <Card className="p-4 min-h-[110px]">
            <QrCode className="w-5 h-5 text-primary mb-2" />
            <p className="text-xs text-muted-foreground truncate">{t('owner.tablesCount')}</p>
            <p className="text-2xl font-bold truncate">{stats?.tableCount ?? 0}</p>
          </Card>
          <Link to="/owner/spins">
            <Card className="p-4 min-h-[110px] hover:shadow-md transition border-primary/30">
              <Trophy className="w-5 h-5 text-primary mb-2" />
              <p className="text-xs text-muted-foreground truncate">{t('owner.spinWinners')}</p>
              <p className="text-2xl font-bold truncate">{totalWinners}</p>
            </Card>
          </Link>
          <Link to="/owner/finance?tab=tips">
            <Card className="p-4 min-h-[110px] hover:shadow-md transition border-primary/30">
              <Heart className="w-5 h-5 text-primary mb-2" />
              <p className="text-xs text-muted-foreground truncate">💝 Digital Tips (pending)</p>
              <p className="text-2xl font-bold truncate text-amber-600 dark:text-amber-400">৳{totalTipBalance.toFixed(0)}</p>
              <p className="text-[10px] text-muted-foreground mt-1 truncate">{t('owner.totalEarned')}: ৳{totalTipEarned.toFixed(0)}</p>
            </Card>
          </Link>
          <Link to="/owner/memberships">
            <Card className="p-4 min-h-[110px] hover:shadow-md transition border-primary/30">
              <Crown className="w-5 h-5 text-primary mb-2" />
              <p className="text-xs text-muted-foreground truncate">{t('owner.totalMembers')}</p>
              <p className="text-2xl font-bold truncate">{memberStats?.total_members ?? 0}</p>
              {memberStats?.top_customer_masked && (
                <p className="text-[10px] text-muted-foreground mt-1 truncate">
                  {t('owner.top')}: {memberStats.top_customer_masked} · ৳{Number(memberStats.top_customer_spent).toFixed(0)}
                </p>
              )}
            </Card>
          </Link>
        </div>
      )}

      <AIInsightsCard restaurantId={restaurant.id} />





      {/* Spin Winners */}
      <Card className="p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            🎁 {t('owner.recentSpinWinners')}
          </h3>
          <Link to="/owner/spins" className="text-xs text-primary font-semibold">{t('owner.viewAll')} →</Link>
        </div>
        {recentWinners.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">{t('owner.noWinnersYet')}</p>
        ) : (
          <div className="space-y-2">
            {recentWinners.slice(0, winnersVisible).map((w) => {
              const tableNum = (w.orders as { table_number: number } | null)?.table_number;
              return (
                <div key={w.id} className="flex items-center justify-between gap-3 p-3 bg-muted rounded-lg">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate">🎁 {w.prize_label}</p>
                    <p className="text-xs text-muted-foreground">
                      {tableNum ? `${t('owner.table')} ${tableNum}` : t('owner.noTable')} · 📱 {maskPhone(w.customer_phone)}
                    </p>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-1 rounded-full whitespace-nowrap ${
                    w.status === 'verified' ? 'bg-green-100 text-green-700' :
                    w.status === 'pending_verify' ? 'bg-orange-100 text-orange-700' :
                    w.status === 'redeemed' ? 'bg-secondary text-secondary-foreground' :
                    'bg-primary/10 text-primary'
                  }`}>
                    {w.status === 'won' ? t('owner.spinNew') :
                     w.status === 'pending_verify' ? t('owner.spinVerifyPending') :
                     w.status === 'verified' ? t('owner.spinReadyGive') :
                     t('owner.spinGiven')}
                  </span>
                </div>
              );
            })}
            {recentWinners.length > winnersVisible && (
              <div className="pt-2 flex justify-center">
                <Button variant="outline" size="sm" onClick={() => setWinnersVisible((v) => v + 10)}>
                  {t('common.seeMore')} ({recentWinners.length - winnersVisible})
                </Button>
              </div>
            )}
            {winnersVisible > 10 && recentWinners.length <= winnersVisible && (
              <div className="pt-2 flex justify-center">
                <Button variant="ghost" size="sm" onClick={() => setWinnersVisible(10)}>
                  {t('common.seeLess')}
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Quick Start — only show if owner hasn't received any orders yet */}
      {(!stats || stats.totalOrders === 0) && (
        <Card className="p-5">
          <h3 className="font-bold mb-3">{t('owner.quickStart')}</h3>
          <ol className="space-y-2 text-sm">
            <li>1. <Link to="/owner/menu-hub?tab=menu" className="text-primary font-medium">{t('owner.quickStartStep1')}</Link></li>
            <li>2. <Link to="/owner/menu-hub?tab=tables" className="text-primary font-medium">{t('owner.quickStartStep2Prefix')}</Link> {t('owner.quickStartStep2Suffix')}</li>
            <li>3. <Link to="/owner/orders" className="text-primary font-medium">{t('owner.ordersTitle')}</Link> · <Link to="/owner/kitchen" className="text-primary font-medium">{t('owner.kitchenTitle')}</Link> — {t('owner.quickStartStep3', { orders: '', kitchen: '' }).replace(/\{\{[^}]+\}\}/g,'').replace(/\s+/g,' ').trim()}</li>
          </ol>
        </Card>
      )}
      <ChatFloatingButton restaurantId={restaurant.id} />
    </div>
  );
};

export default OwnerDashboard;
