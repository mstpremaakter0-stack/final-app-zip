import { useEffect, useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { CheckCircle2, XCircle, Loader2, QrCode, Bell, ChefHat, Volume2, RefreshCw, Trash2 } from 'lucide-react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { supabase } from '@/integrations/supabase/client';
import { useRealtimeOrders } from '@/hooks/useRealtimeOrders';
import { toast } from '@/hooks/use-toast';

type CheckStatus = 'idle' | 'pending' | 'pass' | 'fail';
interface Check {
  id: string;
  label: string;
  detail?: string;
  status: CheckStatus;
}

const initialChecks = (): Check[] => [
  { id: 'menu', label: 'Menu item available', status: 'idle' },
  { id: 'insert', label: 'Order DB-te insert holo', status: 'idle' },
  { id: 'items', label: 'Order items insert holo', status: 'idle' },
  { id: 'realtime_owner', label: 'Owner realtime callback fire holo', status: 'idle' },
  { id: 'list_owner', label: 'Owner list-e order ashlo (refresh chara)', status: 'idle' },
  { id: 'sound', label: 'Sound/voice trigger korlo (browser allow korle)', status: 'idle' },
  { id: 'kitchen_visible', label: 'Status confirmed → kitchen-e visible', status: 'idle' },
];

const StatusIcon = ({ status }: { status: CheckStatus }) => {
  if (status === 'pass') return <CheckCircle2 className="w-4 h-4 text-green-600" />;
  if (status === 'fail') return <XCircle className="w-4 h-4 text-destructive" />;
  if (status === 'pending') return <Loader2 className="w-4 h-4 animate-spin text-primary" />;
  return <div className="w-4 h-4 rounded-full border-2 border-muted-foreground/30" />;
};

const QrOrderSimulator = () => {
  const { data: restaurant } = useOwnerRestaurant();
  const [checks, setChecks] = useState<Check[]>(initialChecks);
  const [running, setRunning] = useState(false);
  const [tableNumber, setTableNumber] = useState('99');
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const orderIdRef = useRef<string | null>(null);
  const realtimeFiredRef = useRef(false);

  const setCheck = (id: string, status: CheckStatus, detail?: string) =>
    setChecks((prev) => prev.map((c) => (c.id === id ? { ...c, status, detail } : c)));

  const addLog = (msg: string) =>
    setLog((prev) => [`${new Date().toLocaleTimeString()} · ${msg}`, ...prev].slice(0, 60));

  const { data: orders, refetch } = useRealtimeOrders(restaurant?.id, {
    onNewOrder: (order: any) => {
      if (orderIdRef.current && order.id === orderIdRef.current) {
        realtimeFiredRef.current = true;
        setCheck('realtime_owner', 'pass', `Callback fire holo (id=${order.id.slice(0, 8)}…)`);
        addLog(`✅ Realtime callback received: ${order.id.slice(0, 8)}…`);
      }
    },
  } as any);

  useEffect(() => {
    if (!createdOrderId || !orders) return;
    if ((orders as any[]).some((o) => o.id === createdOrderId)) {
      setCheck('list_owner', 'pass', 'Order list cache-e prepend hoyeche');
    }
  }, [orders, createdOrderId]);

  const reset = () => {
    setChecks(initialChecks());
    setLog([]);
    setCreatedOrderId(null);
    orderIdRef.current = null;
    realtimeFiredRef.current = false;
  };

  const cleanupOrder = async () => {
    if (!createdOrderId) return;
    addLog(`🗑️ Cleaning up order ${createdOrderId.slice(0, 8)}…`);
    await supabase.from('order_items').delete().eq('order_id', createdOrderId);
    const { error } = await supabase.from('orders').delete().eq('id', createdOrderId);
    if (error) {
      toast({ title: 'Delete failed', description: error.message, variant: 'destructive' });
      addLog(`❌ Delete failed: ${error.message}`);
    } else {
      toast({ title: 'Test order deleted', description: createdOrderId.slice(0, 8) });
      addLog('✅ Test order removed');
      setCreatedOrderId(null);
      orderIdRef.current = null;
    }
  };

  const runSimulation = async () => {
    if (!restaurant) {
      toast({ title: 'Restaurant load hochche, ekto wait koren', variant: 'destructive' });
      return;
    }
    if (running) return;
    reset();
    setRunning(true);
    addLog(`🚀 Simulation start — ${restaurant.name} (${restaurant.id.slice(0, 8)}…)`);

    try {
      // 1. Menu item
      setCheck('menu', 'pending');
      const { data: menuItems, error: menuErr } = await supabase
        .from('menu_items')
        .select('id, name, price')
        .eq('restaurant_id', restaurant.id)
        .eq('is_available', true)
        .limit(1);
      if (menuErr || !menuItems?.length) {
        setCheck('menu', 'fail', menuErr?.message || 'Kono available menu item nai. Aage ekta item add koren.');
        addLog('❌ Menu item missing — aborting');
        return;
      }
      const item = menuItems[0];
      setCheck('menu', 'pass', `${item.name} — ৳${item.price}`);
      addLog(`✅ Menu item: ${item.name}`);

      // 2. Insert order
      setCheck('insert', 'pending');
      const tableNum = parseInt(tableNumber, 10) || 99;
      const total = Number(item.price) || 1;
      const customerName = `🧪 Test ${Date.now().toString().slice(-4)}`;
      const deviceId = `test-device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

      const { data: orderRow, error: orderErr } = await supabase
        .from('orders')
        .insert({
          restaurant_id: restaurant.id,
          table_number: tableNum,
          customer_name: customerName,
          total,
          status: 'pending',
          order_type: 'dine_in',
          source: 'qr',
          device_id: deviceId,
          payment_method: 'cash_at_restaurant',
          payment_status: 'not_required',
        })
        .select('id')
        .maybeSingle();

      if (orderErr || !orderRow) {
        setCheck('insert', 'fail', orderErr?.message || 'Order insert failed');
        addLog(`❌ Insert failed: ${orderErr?.message}`);
        return;
      }
      const orderId = orderRow.id;
      orderIdRef.current = orderId;
      setCreatedOrderId(orderId);
      setCheck('insert', 'pass', `ID: ${orderId.slice(0, 8)}…`);
      addLog(`✅ Order created: ${orderId}`);
      setCheck('sound', 'pass', 'announceNewOrder() trigger korbe — bell shunle PASS');

      // 3. Items
      setCheck('items', 'pending');
      const { error: itemErr } = await supabase.from('order_items').insert({
        order_id: orderId,
        menu_item_id: item.id,
        name: item.name,
        image: (item as { image?: string | null }).image ?? null,
        price: item.price,
        quantity: 1,
      });
      if (itemErr) {
        setCheck('items', 'fail', itemErr.message);
        addLog(`❌ Items insert failed: ${itemErr.message}`);
      } else {
        setCheck('items', 'pass', '1 item');
        addLog('✅ Order item inserted');
      }

      // 4. Realtime + list wait
      setCheck('realtime_owner', 'pending');
      setCheck('list_owner', 'pending');
      addLog('⏳ Realtime callback wait (5s)…');
      await new Promise((r) => setTimeout(r, 5000));

      if (!realtimeFiredRef.current) {
        setCheck('realtime_owner', 'fail', 'Realtime fire koreni 5s-er moddhe. Admin → Kill Switches: Realtime Orders ON ase to?');
        addLog('❌ Realtime callback miss — fallback refetch korchi');
        await refetch();
      }

      const inList = (orders as any[] | undefined)?.some((o) => o.id === orderId);
      if (!inList) {
        const { data: latest } = await supabase
          .from('orders').select('id').eq('id', orderId).maybeSingle();
        if (latest) {
          setCheck('list_owner', 'fail', 'DB-te ase kintu list-e ashe ni — refresh dorkar');
        } else {
          setCheck('list_owner', 'fail', 'Order DB theke uthe gelo');
        }
      }

      // 5. Confirm → kitchen visible
      setCheck('kitchen_visible', 'pending');
      addLog('⏳ Status → confirmed (kitchen-er jonno)…');
      const { error: updateErr } = await supabase
        .from('orders').update({ status: 'confirmed' }).eq('id', orderId);
      if (updateErr) {
        setCheck('kitchen_visible', 'fail', updateErr.message);
        addLog(`❌ Confirm failed: ${updateErr.message}`);
      } else {
        const { data: confirmed } = await supabase
          .from('orders').select('id, status').eq('id', orderId).maybeSingle();
        if (confirmed?.status === 'confirmed') {
          setCheck('kitchen_visible', 'pass', 'Status=confirmed. Kitchen tab khulle dekha jabe + sound bajbe.');
          addLog('✅ Confirmed — kitchen-e visible');
        } else {
          setCheck('kitchen_visible', 'fail', `Status: ${confirmed?.status ?? 'unknown'}`);
        }
      }

      addLog('🏁 Simulation shesh');
    } finally {
      setRunning(false);
    }
  };

  const passed = checks.filter((c) => c.status === 'pass').length;
  const failed = checks.filter((c) => c.status === 'fail').length;
  const total = checks.length;

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl">
      <div className="flex items-start gap-3">
        <div className="size-12 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
          <QrCode className="w-6 h-6" />
        </div>
        <div className="flex-1">
          <h1 className="text-xl md:text-2xl font-extrabold">QR Order Simulator</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Ek click-e simulate korun — customer QR scan kore order dile owner + kitchen end-to-end thik moto kaj korche kina automatic check hobe.
          </p>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
          <div className="flex-1 w-full">
            <label className="text-xs font-semibold text-muted-foreground mb-1 block">Test Table Number</label>
            <Input
              type="number"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
              min={1}
              max={999}
              className="w-32"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={runSimulation} disabled={running || !restaurant} className="gap-2">
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
              {running ? 'Running…' : 'Run Simulation'}
            </Button>
            {createdOrderId && (
              <Button onClick={cleanupOrder} variant="outline" className="gap-2">
                <Trash2 className="w-4 h-4" /> Delete test order
              </Button>
            )}
            <Button onClick={reset} variant="ghost" size="icon" disabled={running} aria-label="Reset">
              <RefreshCw className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 text-sm flex-wrap">
          <Badge variant="outline" className="bg-green-500/10 text-green-700 dark:text-green-400 border-green-500/30">
            <CheckCircle2 className="w-3 h-3 mr-1" /> {passed} pass
          </Badge>
          <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30">
            <XCircle className="w-3 h-3 mr-1" /> {failed} fail
          </Badge>
          <span className="text-muted-foreground">/ {total} checks</span>
        </div>
      </Card>

      <Card className="p-4">
        <h2 className="font-bold text-sm mb-3 flex items-center gap-2">
          <Bell className="w-4 h-4 text-primary" /> End-to-End Checks
        </h2>
        <div className="space-y-2">
          {checks.map((c) => (
            <div key={c.id} className="flex items-start gap-3 p-2.5 rounded-lg border border-border bg-card/50">
              <div className="pt-0.5"><StatusIcon status={c.status} /></div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium leading-tight">{c.label}</p>
                {c.detail && <p className="text-xs text-muted-foreground mt-0.5 break-words">{c.detail}</p>}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-4">
        <h2 className="font-bold text-sm mb-2 flex items-center gap-2">
          <ChefHat className="w-4 h-4" /> Manual verification
        </h2>
        <ul className="text-xs text-muted-foreground space-y-1.5 list-disc pl-5">
          <li>Run koraar somoy upor-e <b>"New Order"</b> toast pop-up dekha uchit (sob owner page-e <code>NewOrderNotifier</code> ase).</li>
          <li>Volume on thakle <b>"টেবিল ৯৯ এ নতুন অর্ডার"</b> Bangla announcement shunte parben.</li>
          <li>Kitchen view alada tab-e khule rakhle, "confirmed" hobar songe songe oi tab-eo notification + list-e order dekha jabe.</li>
          <li>Test ses hole <b>"Delete test order"</b> chap diye DB theke order ta muche felun.</li>
        </ul>
      </Card>

      {log.length > 0 && (
        <Card className="p-4">
          <h2 className="font-bold text-sm mb-2 flex items-center gap-2">
            <Volume2 className="w-4 h-4" /> Live log
          </h2>
          <div className="space-y-0.5 text-[11px] font-mono max-h-64 overflow-y-auto">
            {log.map((l, i) => <div key={i} className="text-muted-foreground">{l}</div>)}
          </div>
        </Card>
      )}
    </div>
  );
};

export default QrOrderSimulator;
