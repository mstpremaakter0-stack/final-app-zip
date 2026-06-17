import { useState } from 'react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useItemAnalytics, usePeakHours } from '@/hooks/useAnalytics';
import { FeatureGate } from '@/components/FeatureGate';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TrendingUp, AlertTriangle, Flame, Calendar } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const AnalyticsPage = () => (
  <FeatureGate feature={'analytics_dashboard' as any} blockEntirePage title="Analytics Dashboard">
    <AnalyticsInner />
  </FeatureGate>
);

const AnalyticsInner = () => {
  const { t, i18n } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const [days, setDays] = useState(30);
  const { data: items = [] } = useItemAnalytics(restaurant?.id, days);
  const { data: peaks = [] } = usePeakHours(restaurant?.id, days);

  const isBn = i18n.language === 'bn';
  const DAYS = isBn
    ? ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const topItems = items.filter(i => i.total_qty > 0).slice(0, 10);
  const deadStock = items.filter(i => i.total_qty === 0 && i.is_available);
  const maxOrders = Math.max(1, ...peaks.map(p => Number(p.order_count)));

  // Build heatmap matrix [day][hour]
  const heatmap: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
  peaks.forEach(p => { heatmap[p.day_of_week][p.hour_of_day] = Number(p.order_count); });

  return (
    <div className="p-4 md:p-6 max-w-6xl space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-extrabold">{t('owner.analyticsTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('owner.analyticsSubtitle')}</p>
        </div>
        <div className="flex gap-1">
          {[7, 30, 90].map(d => (
            <Button key={d} size="sm" variant={days === d ? 'default' : 'outline'} onClick={() => setDays(d)}>
              {d} {t('owner.daysSuffix')}
            </Button>
          ))}
        </div>
      </div>

      {/* Top items */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Flame className="w-5 h-5 text-primary" />
          <h3 className="font-bold">{t('owner.topSellers')}</h3>
        </div>
        {topItems.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">{t('owner.noData')}</p>
        ) : (
          <div className="space-y-2">
            {topItems.map((it, idx) => {
              const max = Number(topItems[0].total_qty);
              const pct = (Number(it.total_qty) / max) * 100;
              return (
                <div key={it.menu_item_id}>
                  <div className="flex justify-between text-sm mb-1">
                    <span><span className="text-muted-foreground mr-2">#{idx + 1}</span>{it.name}</span>
                    <span className="font-bold">{it.total_qty} · ৳{Number(it.total_revenue).toFixed(0)}</span>
                  </div>
                  <div className="h-2 bg-secondary rounded"><div className="h-full bg-primary rounded" style={{ width: `${pct}%` }} /></div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Dead stock */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle className="w-5 h-5 text-destructive" />
          <h3 className="font-bold">{t('owner.deadStock')}</h3>
          <Badge variant="outline">{deadStock.length} {t('owner.itemsCount')}</Badge>
        </div>
        {deadStock.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-3">{t('owner.deadStockEmpty')}</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
            {deadStock.map(it => (
              <div key={it.menu_item_id} className="p-2 bg-secondary rounded">
                <p className="font-medium text-sm">{it.name}</p>
                <p className="text-xs text-muted-foreground">{it.category}</p>
              </div>
            ))}
          </div>
        )}
        {deadStock.length > 0 && (
          <p className="text-xs text-muted-foreground mt-3">{t('owner.deadStockTip')}</p>
        )}
      </Card>

      {/* Peak hours heatmap */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Calendar className="w-5 h-5 text-primary" />
          <h3 className="font-bold">{t('owner.peakHoursTitle')}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="text-xs">
            <thead>
              <tr>
                <th className="p-1"></th>
                {Array.from({ length: 24 }).map((_, h) => (
                  <th key={h} className="p-1 w-7 text-center text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS.map((day, d) => (
                <tr key={d}>
                  <td className="p-1 font-medium pr-2">{day}</td>
                  {heatmap[d].map((count, h) => {
                    const intensity = count / maxOrders;
                    return (
                      <td key={h} className="p-0.5">
                        <div
                          className="w-6 h-6 rounded text-[9px] flex items-center justify-center"
                          style={{
                            backgroundColor: count === 0 ? 'hsl(var(--secondary))' : `hsl(var(--primary) / ${0.15 + intensity * 0.85})`,
                            color: intensity > 0.5 ? 'white' : 'inherit',
                          }}
                          title={`${day} ${h}:00 — ${count} ${t('owner.ordersUnit')}`}
                        >
                          {count > 0 ? count : ''}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground mt-3">{t('owner.peakHoursTip')}</p>
      </Card>

      {/* All items revenue table */}
      <Card className="p-0 overflow-hidden">
        <div className="p-4 border-b border-border flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-primary" />
          <h3 className="font-bold">{t('owner.fullItemPerf')}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary text-left">
              <tr>
                <th className="p-3">{t('owner.th_item')}</th>
                <th className="p-3">{t('owner.th_sales')}</th>
                <th className="p-3">{t('owner.th_revenue')}</th>
                <th className="p-3">{t('owner.th_lastOrder')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map(it => (
                <tr key={it.menu_item_id} className="border-t border-border">
                  <td className="p-3">{it.name}</td>
                  <td className="p-3">{it.total_qty}</td>
                  <td className="p-3 font-bold">৳{Number(it.total_revenue).toFixed(0)}</td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {it.last_ordered_at ? new Date(it.last_ordered_at).toLocaleDateString(isBn ? 'bn-BD' : 'en-US') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

export default AnalyticsPage;
