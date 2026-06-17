import { useState } from 'react';
import { useTranslation, Trans } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Building2, TrendingUp, TrendingDown, ShoppingBag, Receipt, Wallet } from 'lucide-react';
import { useMultiOutletAnalytics } from '@/hooks/useMultiOutletAnalytics';
import { useOwnerRestaurants } from '@/hooks/useOwnerRestaurant';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, LineChart, Line, CartesianGrid, Legend } from 'recharts';
import { cn } from '@/lib/utils';

const RANGE_OPTIONS = [
  { label: '7d', value: 7 },
  { label: '30d', value: 30 },
  { label: '90d', value: 90 },
];

export default function MultiOutletAnalytics() {
  const { t } = useTranslation();
  const [days, setDays] = useState(30);
  const { data: outlets = [] } = useOwnerRestaurants();
  const { data, isLoading } = useMultiOutletAnalytics(days);

  if (outlets.length < 2) {
    return (
      <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Building2 className="w-6 h-6 text-primary" /> {t('ownerMulti.title')}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t('ownerMulti.subtitle')}
          </p>
        </div>

        <Card className="p-6 text-center space-y-3 border-dashed">
          <div className="w-16 h-16 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
            <Building2 className="w-8 h-8 text-primary" />
          </div>
          <h2 className="text-lg font-extrabold">{t('ownerMulti.outletCount', { count: outlets.length })}</h2>
          <p className="text-sm text-muted-foreground">
            {t('ownerMulti.openSecondBranch')}
          </p>
          <ul className="text-sm text-left max-w-sm mx-auto space-y-1.5">
            <li>{t('ownerMulti.feature1')}</li>
            <li>{t('ownerMulti.feature2')}</li>
            <li>{t('ownerMulti.feature3')}</li>
            <li>{t('ownerMulti.feature4')}</li>
            <li>{t('ownerMulti.feature5')}</li>
          </ul>
          <div className="pt-3 border-t mt-4">
            <p className="text-xs text-muted-foreground mb-2">
              <Trans i18nKey="ownerMulti.addOutletHint" components={{ 1: <strong /> }} />
            </p>
          </div>
        </Card>
      </div>
    );
  }

  const totals = data?.totals;
  const list = data?.outlets ?? [];
  const daily = data?.daily ?? [];
  const top = list[0];

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-7xl">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Building2 className="w-6 h-6 text-primary" /> {t('ownerMulti.title')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('ownerMulti.outletsRange', { count: outlets.length, days })}</p>
        </div>
        <div className="flex gap-1 bg-secondary rounded-lg p-1">
          {RANGE_OPTIONS.map((r) => (
            <button
              key={r.value}
              onClick={() => setDays(r.value)}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-md transition-colors',
                days === r.value ? 'bg-background shadow' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-32 bg-muted rounded-xl animate-pulse" />)}
        </div>
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><Wallet className="w-3.5 h-3.5"/>{t('ownerMulti.totalRevenue')}</div>
              <p className="text-2xl font-extrabold mt-1">৳{Math.round(totals?.total_revenue ?? 0).toLocaleString()}</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShoppingBag className="w-3.5 h-3.5"/>{t('ownerMulti.ordersPos')}</div>
              <p className="text-2xl font-extrabold mt-1">
                {(totals?.orders_count ?? 0) + (totals?.pos_count ?? 0)}
              </p>
              <p className="text-[10px] text-muted-foreground">{t('ownerMulti.qrPos', { qr: totals?.orders_count ?? 0, pos: totals?.pos_count ?? 0 })}</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><Receipt className="w-3.5 h-3.5"/>{t('ownerMulti.expenses')}</div>
              <p className="text-2xl font-extrabold mt-1 text-amber-600">৳{Math.round(totals?.expenses_total ?? 0).toLocaleString()}</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                {(totals?.net_profit ?? 0) >= 0 ? <TrendingUp className="w-3.5 h-3.5 text-emerald-600"/> : <TrendingDown className="w-3.5 h-3.5 text-destructive"/>}
                {t('ownerMulti.netProfit')}
              </div>
              <p className={cn('text-2xl font-extrabold mt-1', (totals?.net_profit ?? 0) >= 0 ? 'text-emerald-600' : 'text-destructive')}>
                ৳{Math.round(totals?.net_profit ?? 0).toLocaleString()}
              </p>
            </Card>
          </div>

          {/* Daily trend */}
          <Card className="p-4">
            <h3 className="font-bold mb-3">{t('ownerMulti.dailyTrend')}</h3>
            {daily.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('ownerMulti.noData')}</p>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={daily}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }}
                    formatter={(v: any, k: string) => k === 'revenue' ? `৳${Math.round(v).toLocaleString()}` : v}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="orders" stroke="hsl(var(--accent-foreground))" strokeWidth={1.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </Card>

          {/* Outlet comparison bar */}
          <Card className="p-4">
            <h3 className="font-bold mb-3">{t('ownerMulti.comparisonHeading')}</h3>
            <ResponsiveContainer width="100%" height={Math.max(200, list.length * 50)}>
              <BarChart data={list} layout="vertical" margin={{ left: 80 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis type="number" tick={{ fontSize: 10 }} />
                <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }}
                  formatter={(v: any) => `৳${Math.round(v).toLocaleString()}`}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="total_revenue" name={t('ownerMulti.colRevenue')} fill="hsl(var(--primary))" radius={[0, 6, 6, 0]} />
                <Bar dataKey="expenses_total" name={t('ownerMulti.colExpenses')} fill="hsl(var(--muted-foreground))" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          {/* Per-outlet breakdown */}
          <Card className="p-4">
            <h3 className="font-bold mb-3">{t('ownerMulti.outletBreakdown')}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs text-muted-foreground border-b">
                    <th className="text-left py-2">{t('ownerMulti.colOutlet')}</th>
                    <th className="text-right py-2">{t('ownerMulti.colOrders')}</th>
                    <th className="text-right py-2">{t('ownerMulti.colPos')}</th>
                    <th className="text-right py-2">{t('ownerMulti.colRevenue')}</th>
                    <th className="text-right py-2">{t('ownerMulti.colExpenses')}</th>
                    <th className="text-right py-2">{t('ownerMulti.colProfit')}</th>
                    <th className="text-right py-2">{t('ownerMulti.colMargin')}</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((s) => {
                    const margin = s.total_revenue > 0 ? (s.net_profit / s.total_revenue) * 100 : 0;
                    const isTop = s.restaurant_id === top?.restaurant_id;
                    return (
                      <tr key={s.restaurant_id} className="border-b last:border-0 hover:bg-secondary/40">
                        <td className="py-2 font-medium">
                          {s.name}
                          {isTop && <span className="ml-2 text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-bold">{t('ownerMulti.topBadge')}</span>}
                        </td>
                        <td className="text-right">{s.orders_count}</td>
                        <td className="text-right">{s.pos_count}</td>
                        <td className="text-right font-bold">৳{Math.round(s.total_revenue).toLocaleString()}</td>
                        <td className="text-right text-amber-600">৳{Math.round(s.expenses_total).toLocaleString()}</td>
                        <td className={cn('text-right font-bold', s.net_profit >= 0 ? 'text-emerald-600' : 'text-destructive')}>
                          ৳{Math.round(s.net_profit).toLocaleString()}
                        </td>
                        <td className={cn('text-right text-xs', margin >= 20 ? 'text-emerald-600' : margin >= 0 ? 'text-amber-600' : 'text-destructive')}>
                          {margin.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
