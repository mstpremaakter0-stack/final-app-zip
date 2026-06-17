import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CalendarDays, TrendingUp, TrendingDown, AlertTriangle, FileDown } from 'lucide-react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useDailyReports, useShiftHistory } from '@/hooks/useCashShifts';
import { cn } from '@/lib/utils';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { downloadDailyReportsPDF } from '@/lib/revenuePdf';

const DailyReports = () => {
  const { t, i18n } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: reports = [] } = useDailyReports(restaurant?.id, 30);
  const { data: shifts = [] } = useShiftHistory(restaurant?.id, 60);
  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-US';

  // Status filter for online orders
  type StatusFilter = 'all' | 'completed' | 'processing' | 'cancelled';
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Online/delivery orders — aggregated per day, merged into reports
  const { data: onlineRaw = [] } = useQuery({
    queryKey: ['daily-online-sales-raw', restaurant?.id],
    enabled: !!restaurant?.id,
    queryFn: async () => {
      const since = new Date();
      since.setDate(since.getDate() - 60);
      const { data } = await supabase
        .from('online_orders')
        .select('total, status, created_at')
        .eq('restaurant_id', restaurant!.id)
        .gte('created_at', since.toISOString());
      return (data || []) as Array<{ total: number; status: string; created_at: string }>;
    },
  });

  const onlineByDate = useMemo(() => {
    const COMPLETED = new Set(['paid', 'served', 'delivered', 'picked_up', 'completed']);
    const PROCESSING = new Set(['pending', 'preparing', 'confirmed', 'ready', 'cooking']);
    const match = (s: string) => {
      if (statusFilter === 'all') return s !== 'cancelled';
      if (statusFilter === 'cancelled') return s === 'cancelled';
      if (statusFilter === 'completed') return COMPLETED.has(s);
      if (statusFilter === 'processing') return PROCESSING.has(s);
      return true;
    };
    const map: Record<string, { total: number; count: number }> = {};
    onlineRaw.filter((o) => match(o.status)).forEach((o) => {
      const d = new Date(o.created_at).toISOString().slice(0, 10);
      map[d] = map[d] || { total: 0, count: 0 };
      map[d].total += Number(o.total);
      map[d].count += 1;
    });
    return map;
  }, [onlineRaw, statusFilter]);

  const fallback = useMemo(() => {
    if (reports.length > 0) return [];
    const map = new Map<string, any>();
    shifts.filter((s) => s.status !== 'open').forEach((s) => {
      const d = new Date(s.opened_at).toISOString().slice(0, 10);
      const cur = map.get(d) ?? { report_date: d, cash_total: 0, bkash_total: 0, nagad_total: 0, card_total: 0, other_total: 0, grand_total: 0, expected_cash: 0, actual_cash: 0, variance: 0, order_count: 0, shift_count: 0 };
      cur.cash_total += Number(s.cash_sales);
      cur.bkash_total += Number(s.bkash_sales);
      cur.nagad_total += Number(s.nagad_sales);
      cur.card_total += Number(s.card_sales);
      cur.other_total += Number(s.other_sales);
      cur.grand_total += Number(s.total_sales);
      cur.expected_cash += Number(s.expected_cash);
      cur.actual_cash += Number(s.actual_cash ?? 0);
      cur.variance += Number(s.variance ?? 0);
      cur.order_count += Number(s.order_count);
      cur.shift_count += 1;
      map.set(d, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.report_date.localeCompare(a.report_date));
  }, [reports, shifts]);

  // Merge online orders into the base list and also include online-only days
  const list: any[] = useMemo(() => {
    const base = (reports.length > 0 ? reports : fallback) as any[];
    const byDate = new Map<string, any>();
    base.forEach((r) => byDate.set(r.report_date, { ...r, online_total: 0, online_count: 0 }));
    Object.entries(onlineByDate as Record<string, { total: number; count: number }>).forEach(([d, v]) => {
      const cur = byDate.get(d) || {
        report_date: d, cash_total: 0, bkash_total: 0, nagad_total: 0, card_total: 0, other_total: 0,
        grand_total: 0, expected_cash: 0, actual_cash: 0, variance: 0, order_count: 0, shift_count: 0,
        online_total: 0, online_count: 0,
      };
      cur.online_total = (cur.online_total || 0) + v.total;
      cur.online_count = (cur.online_count || 0) + v.count;
      cur.grand_total = Number(cur.grand_total || 0) + v.total;
      cur.order_count = Number(cur.order_count || 0) + v.count;
      byDate.set(d, cur);
    });
    return Array.from(byDate.values()).sort((a, b) => b.report_date.localeCompare(a.report_date));
  }, [reports, fallback, onlineByDate]);

  // Date range filter (default: last 30 days)
  const today = new Date().toISOString().slice(0, 10);
  const thirtyAgo = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(thirtyAgo);
  const [to, setTo] = useState(today);

  const filtered = useMemo(
    () => list.filter((r) => r.report_date >= from && r.report_date <= to),
    [list, from, to],
  );

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-primary" />
            {t('ownerReports.title')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('ownerReports.subtitle')}</p>
        </div>
      </div>

      <Card className="p-3 flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label className="text-xs">শুরুর তারিখ</Label>
          <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="w-44" />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">শেষ তারিখ</Label>
          <Input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} className="w-44" />
        </div>
        <div className="flex gap-2 ml-auto">
          <Button
            variant="outline"
            size="sm"
            onClick={() => { setFrom(thirtyAgo); setTo(today); }}
          >৩০ দিন</Button>
          <Button
            size="sm"
            disabled={filtered.length === 0}
            onClick={() => downloadDailyReportsPDF(filtered, { from, to }, restaurant?.name)}
          >
            <FileDown className="w-4 h-4 mr-1.5" /> PDF এক্সপোর্ট
          </Button>
        </div>
        <div className="basis-full flex flex-wrap items-center gap-1.5">
          <Label className="text-xs mr-1">অনলাইন স্ট্যাটাস:</Label>
          {(['all','completed','processing','cancelled'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`text-[10px] px-2 py-1 rounded font-bold ${statusFilter === s ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'}`}
            >
              {s === 'all' ? 'সব (বাতিল বাদে)' : s === 'completed' ? 'সম্পন্ন' : s === 'processing' ? 'প্রসেসিং' : 'বাতিল'}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted-foreground basis-full">
          {filtered.length} দিনের রিপোর্ট · {from} → {to}
        </p>
      </Card>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">
          {t('ownerReports.empty')}
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const v = Number(r.variance ?? 0);
            const big = v < -100;
            return (
              <Card key={r.report_date} className={cn('p-4 space-y-3', big && 'border-2 border-destructive')}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <p className="font-bold text-lg">{new Date(r.report_date).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</p>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="px-2 py-0.5 rounded-full bg-secondary">{t('ownerReports.shifts', { count: r.shift_count ?? 1 })}</span>
                    <span className="px-2 py-0.5 rounded-full bg-secondary">{t('ownerReports.ordersCount', { count: r.order_count })}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                  <Bucket label="💵 Cash" value={r.cash_total} />
                  <Bucket label="📱 bKash" value={r.bkash_total} />
                  <Bucket label="📱 Nagad" value={r.nagad_total} />
                  <Bucket label="💳 Card" value={r.card_total} />
                  <Bucket label="📌 Other" value={r.other_total} />
                  <Bucket label="🛵 অনলাইন" value={r.online_total || 0} highlight={!!r.online_count} sub={r.online_count ? `${r.online_count} টি` : undefined} />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2 border-t">
                  <Bucket label={t('ownerReports.totalSales')} value={r.grand_total} accent />
                  <Bucket label={t('ownerReports.expectedCash')} value={r.expected_cash} />
                  <Bucket label={t('ownerReports.actualCash')} value={r.actual_cash} />
                  <div className={cn(
                    'p-2 rounded-lg border-2 flex items-center justify-between',
                    Math.abs(v) < 1 ? 'bg-green-500/10 border-green-500/40' :
                    big ? 'bg-destructive/10 border-destructive' :
                    v < 0 ? 'bg-amber-500/10 border-amber-500/40' :
                    v > 0 ? 'bg-blue-500/10 border-blue-500/40' : 'bg-secondary'
                  )}>
                    <div>
                      <p className="text-[10px] uppercase font-bold text-muted-foreground">{t('ownerReports.variance')}</p>
                      <p className={cn('text-lg font-extrabold', big && 'text-destructive', v < 0 && !big && 'text-amber-700', v > 0 && 'text-blue-700', Math.abs(v) < 1 && 'text-green-700')}>
                        {v >= 0 ? '+' : ''}৳{v.toFixed(2)}
                      </p>
                    </div>
                    {big ? <AlertTriangle className="w-5 h-5 text-destructive" /> : v < 0 ? <TrendingDown className="w-5 h-5 text-amber-600" /> : <TrendingUp className="w-5 h-5 text-blue-600" />}
                  </div>
                </div>

                {big && (
                  <div className="text-xs bg-destructive/10 text-destructive p-2 rounded font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> {t('ownerReports.bigVarianceWarn')}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};

const Bucket = ({ label, value, accent, highlight, sub }: { label: string; value: number; accent?: boolean; highlight?: boolean; sub?: string }) => (
  <div className={cn('p-2 rounded-lg bg-background/60 border', accent && 'bg-primary/5 border-primary/30', highlight && 'bg-blue-500/10 border-blue-500/40')}>
    <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-bold">{label}</p>
    <p className={cn('text-base font-extrabold', accent && 'text-primary text-lg', highlight && 'text-blue-700')}>৳{Number(value ?? 0).toFixed(2)}</p>
    {sub && <p className="text-[9px] text-muted-foreground font-semibold">{sub}</p>}
  </div>
);

export default DailyReports;
