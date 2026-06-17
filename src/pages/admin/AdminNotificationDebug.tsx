import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Activity, Bell, ChefHat, Wifi, WifiOff, RefreshCw, MessageSquare } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

interface OrderRow {
  id: string;
  restaurant_id: string;
  table_number: number | null;
  customer_name: string;
  total: number;
  status: string;
  source: string;
  created_at: string;
  order_items?: { id: string; name: string; quantity: number; price: number }[];
}

interface FireEvent {
  id: string;
  ts: number;
  channel: 'owner' | 'kitchen';
  orderId: string;
  table: number | null;
  items: string;
  total: number;
  source: string;
}

const AdminNotificationDebug = () => {
  const [restaurantFilter, setRestaurantFilter] = useState<string>('all');
  const [fireLog, setFireLog] = useState<FireEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const seenIds = useRef<Set<string>>(new Set());

  const { data: restaurants } = useQuery({
    queryKey: ['admin-debug-restaurants'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('restaurants')
        .select('id, name, slug')
        .eq('is_approved', true)
        .order('name');
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: providers } = useQuery({
    queryKey: ['admin-debug-providers'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notification_provider_settings')
        .select('provider_key, category, enabled, last_tested_at, last_test_result')
        .order('category');
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: recentOrders, refetch: refetchOrders, isFetching } = useQuery({
    queryKey: ['admin-debug-recent-orders', restaurantFilter],
    queryFn: async () => {
      let q = supabase
        .from('orders')
        .select('id, restaurant_id, table_number, customer_name, total, status, source, created_at, order_items(id, name, quantity, price)')
        .order('created_at', { ascending: false })
        .limit(25); // Phase 3: cap to 25 recent orders
      if (restaurantFilter !== 'all') q = q.eq('restaurant_id', restaurantFilter);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as OrderRow[];
    },
    // Phase 1a: 5s polling replaces realtime channel for this debug page
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  // Phase 1a: detect new orders from polled list instead of realtime INSERT
  useEffect(() => {
    setConnected(!isFetching || (recentOrders?.length ?? 0) > 0);
    if (!recentOrders) return;
    const newRows = recentOrders.filter((o) => !seenIds.current.has(o.id));
    if (!newRows.length) return;
    // First poll after mount: seed without firing (avoid spam on page open)
    if (seenIds.current.size === 0) {
      newRows.forEach((o) => seenIds.current.add(o.id));
      return;
    }
    const ts = Date.now();
    const events: FireEvent[] = [];
    newRows.forEach((o, i) => {
      seenIds.current.add(o.id);
      const itemStr = (o.order_items ?? []).map((it) => `${it.quantity}x ${it.name}`).join(', ') || '(no items yet)';
      events.push(
        { id: `${o.id}-owner-${ts + i}`, ts: ts + i, channel: 'owner', orderId: o.id, table: o.table_number, items: itemStr, total: Number(o.total), source: o.source },
        { id: `${o.id}-kitchen-${ts + i + 0.5}`, ts: ts + i + 0.5, channel: 'kitchen', orderId: o.id, table: o.table_number, items: itemStr, total: Number(o.total), source: o.source },
      );
    });
    setFireLog((prev) => [...events, ...prev].slice(0, 50));
  }, [recentOrders, isFetching]);


  const restaurantNameById = useMemo(() => {
    const m = new Map<string, string>();
    (restaurants ?? []).forEach((r) => m.set(r.id, r.name));
    return m;
  }, [restaurants]);

  return (
    <div className="p-4 md:p-6 max-w-6xl space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Activity className="w-6 h-6 text-primary" />
            Notification Debug
          </h1>
          <p className="text-sm text-muted-foreground">
            Real-time view of order events, owner/kitchen notification firing, and provider health.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={connected ? 'default' : 'destructive'} className="gap-1">
            {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {connected ? 'Live' : 'Offline'}
          </Badge>
          <Button size="sm" variant="outline" onClick={() => refetchOrders()} disabled={isFetching}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </div>

      {/* Filter */}
      <Card className="p-3 flex items-center gap-3 flex-wrap">
        <span className="text-sm font-medium">Restaurant:</span>
        <Select value={restaurantFilter} onValueChange={setRestaurantFilter}>
          <SelectTrigger className="w-64 h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All restaurants</SelectItem>
            {(restaurants ?? []).map((r) => (
              <SelectItem key={r.id} value={r.id}>{r.name} ({r.slug})</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground ml-auto">
          {fireLog.length} live events · {recentOrders?.length ?? 0} recent orders
        </span>
      </Card>

      {/* Provider status */}
      <div>
        <h2 className="text-sm font-bold mb-2 flex items-center gap-1.5">
          <MessageSquare className="w-4 h-4" /> Notification Provider Status
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
          {(providers ?? []).map((p: any) => {
            const lastResult = p.last_test_result as { success?: boolean; message?: string } | null;
            return (
              <Card key={p.provider_key} className="p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{p.provider_key}</p>
                    <p className="text-muted-foreground capitalize">{p.category}</p>
                  </div>
                  <Badge variant={p.enabled ? 'default' : 'secondary'} className="text-[10px]">
                    {p.enabled ? 'On' : 'Off'}
                  </Badge>
                </div>
                {p.last_tested_at && (
                  <p className="mt-1.5 text-[10px] text-muted-foreground">
                    Last test: {formatDistanceToNow(new Date(p.last_tested_at), { addSuffix: true })}
                    {lastResult && (
                      <span className={lastResult.success ? 'text-green-600' : 'text-destructive'}>
                        {' '}· {lastResult.success ? '✓' : '✗'}
                      </span>
                    )}
                  </p>
                )}
              </Card>
            );
          })}
          {(providers ?? []).length === 0 && (
            <Card className="p-3 text-xs text-muted-foreground col-span-full">
              No providers configured. Visit SMS/Push settings to add.
            </Card>
          )}
        </div>
      </div>

      {/* Realtime fire log */}
      <div>
        <h2 className="text-sm font-bold mb-2 flex items-center gap-1.5">
          <Bell className="w-4 h-4" /> Realtime Notification Fires
        </h2>
        <Card className="divide-y">
          {fireLog.length === 0 && (
            <div className="p-6 text-center text-sm text-muted-foreground">
              Waiting for new orders... place an order from any QR scan and it will appear here instantly.
            </div>
          )}
          {fireLog.map((ev) => (
            <div key={ev.id} className="p-3 flex items-start gap-3">
              <div className="shrink-0">
                {ev.channel === 'owner' ? (
                  <Badge className="gap-1"><Bell className="w-3 h-3" /> Owner</Badge>
                ) : (
                  <Badge variant="secondary" className="gap-1"><ChefHat className="w-3 h-3" /> Kitchen</Badge>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold">
                  Table #{ev.table ?? '—'} · ৳{ev.total.toFixed(0)} · <span className="text-xs uppercase text-muted-foreground">{ev.source}</span>
                </p>
                <p className="text-xs text-muted-foreground truncate">{ev.items}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {formatDistanceToNow(ev.ts, { addSuffix: true })} · order {ev.orderId.slice(0, 8)}
                </p>
              </div>
            </div>
          ))}
        </Card>
      </div>

      {/* Recent orders timeline */}
      <div>
        <h2 className="text-sm font-bold mb-2">Recent Orders (last 25)</h2>
        <Card className="divide-y">
          {(recentOrders ?? []).length === 0 && (
            <div className="p-6 text-center text-sm text-muted-foreground">No orders yet.</div>
          )}
          {(recentOrders ?? []).map((o) => {
            const itemStr = (o.order_items ?? []).map((i) => `${i.quantity}x ${i.name}`).join(', ');
            return (
              <div key={o.id} className="p-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">#{o.table_number ?? '—'}</Badge>
                    <span className="text-sm font-bold">{o.customer_name}</span>
                    <Badge variant="secondary" className="text-[10px] uppercase">{o.source}</Badge>
                    <Badge className="text-[10px]">{o.status}</Badge>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>৳{Number(o.total).toFixed(0)}</span>
                    <span>·</span>
                    <span>{formatDistanceToNow(new Date(o.created_at), { addSuffix: true })}</span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-1 truncate">
                  {restaurantNameById.get(o.restaurant_id) || '—'} · {itemStr || '(no items)'}
                </p>
              </div>
            );
          })}
        </Card>
      </div>
    </div>
  );
};

export default AdminNotificationDebug;
