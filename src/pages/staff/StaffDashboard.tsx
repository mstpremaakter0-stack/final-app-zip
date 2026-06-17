import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStaffSession } from '@/hooks/useStaffSession';
import { useStaffDashboard, staffActions, StaffOrder } from '@/hooks/useStaffDashboard';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { toast } from '@/hooks/use-toast';
import { LogOut, Bell, Clock, Hand, Volume2, VolumeX, KeyRound, Users, Heart } from 'lucide-react';
import { unlockVoice } from '@/lib/banglaVoice';
import { useVoiceMute } from '@/hooks/useVoiceMute';
import { useMyTipWallet } from '@/hooks/useMyTipWallet';

const statusColor: Record<string, string> = {
  pending: 'bg-yellow-500/20 text-yellow-700 dark:text-yellow-400',
  preparing: 'bg-blue-500/20 text-blue-700 dark:text-blue-400',
  ready: 'bg-green-500/20 text-green-700 dark:text-green-400',
  served: 'bg-muted text-muted-foreground',
};

const nextStatus: Record<string, string | null> = {
  pending: 'preparing', preparing: 'ready', ready: 'served', served: null,
};

const getNextStatus = (order: StaffOrder) => {
  if (order.source === 'pos') return order.status === 'preparing' ? 'ready' : null;
  return nextStatus[order.status];
};

const nextLabel: Record<string, string> = {
  preparing: 'রান্না শুরু', ready: 'প্রস্তুত', served: 'সার্ভ করা হলো',
};

const ROLE_LABEL: Record<string, string> = {
  waiter: '🍽️ Waiter', chef: '👨‍🍳 Chef', manager: '👔 Manager',
  cashier: '💳 Cashier', cleaner: '🧹 Cleaner', other: 'Other',
};

const StaffDashboard = () => {
  const { session, logout } = useStaffSession();
  const navigate = useNavigate();
  const { data, isLoading, refetch } = useStaffDashboard(session);
  const [busy, setBusy] = useState<string | null>(null);
  const { muted, toggle: toggleMute } = useVoiceMute();
  const [soundUnlocked, setSoundUnlocked] = useState(false);

  // Redirect to login if no PIN session
  useEffect(() => {
    if (!session) {
      const slug = session ? '' : '';
      navigate('/staff/login', { replace: true });
    }
  }, [session, navigate]);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      const ok = await unlockVoice();
      if (mounted) setSoundUnlocked(ok);
    };
    refresh();

    const onInteract = async () => {
      const ok = await unlockVoice();
      if (!mounted) return;
      setSoundUnlocked(ok);
      if (!ok) return;
      window.removeEventListener('click', onInteract);
      window.removeEventListener('touchstart', onInteract);
      window.removeEventListener('keydown', onInteract);
      window.removeEventListener('pointerdown', onInteract);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };

    window.addEventListener('click', onInteract);
    window.addEventListener('touchstart', onInteract);
    window.addEventListener('keydown', onInteract);
    window.addEventListener('pointerdown', onInteract);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      mounted = false;
      window.removeEventListener('click', onInteract);
      window.removeEventListener('touchstart', onInteract);
      window.removeEventListener('keydown', onInteract);
      window.removeEventListener('pointerdown', onInteract);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  if (!session) return null;

  // Full dashboard
  const handleClaim = async (order: StaffOrder) => {
    setBusy(order.id);
    try { await staffActions.claim(session, order.id); toast({ title: '✅ ক্লেইম করা হলো', description: `Table ${order.table_number}` }); refetch(); }
    catch (e: any) { toast({ title: 'ব্যর্থ', description: e.message, variant: 'destructive' }); }
    setBusy(null);
  };

  const handleAdvance = async (order: StaffOrder) => {
    const nx = getNextStatus(order);
    if (!nx) return;
    setBusy(order.id);
    try { await staffActions.updateStatus(session, order.id, nx); toast({ title: '✅ আপডেট হলো', description: nextLabel[nx] }); refetch(); }
    catch (e: any) { toast({ title: 'ব্যর্থ', description: e.message, variant: 'destructive' }); }
    setBusy(null);
  };

  const handleDismissCall = async (callId: string) => {
    setBusy(callId);
    try { await staffActions.dismissCall(session, callId); refetch(); }
    catch (e: any) { toast({ title: 'ব্যর্থ', description: e.message, variant: 'destructive' }); }
    setBusy(null);
  };

  const handleToggleAttendance = async () => {
    setBusy('att');
    try {
      const res = await staffActions.toggleAttendance(session);
      toast({ title: res.action === 'checked_in' ? '✅ চেক-ইন হয়ে গেছে' : '👋 চেক-আউট হয়ে গেছে', description: res.total_minutes != null ? `${Math.floor(res.total_minutes/60)}ঘ ${res.total_minutes%60}মি` : '' });
      refetch();
    } catch (e: any) { toast({ title: 'ব্যর্থ', description: e.message, variant: 'destructive' }); }
    setBusy(null);
  };

  const orders = data?.orders || [];
  const myOrders = orders.filter(o => o.assigned_staff_id === session.staff_id);
  const unclaimed = orders.filter(o => !o.assigned_staff_id && o.source !== 'pos');
  const posReadyOnly = orders.filter(o => o.source === 'pos' && o.status === 'preparing');
  const otherTaken = orders.filter(o => o.assigned_staff_id && o.assigned_staff_id !== session.staff_id);
  const calls = data?.calls || [];
  const isCheckedIn = !!data?.open_attendance;
  const todayMin = data?.today_minutes || 0;

  return (
    <div className="min-h-screen bg-background pb-20">
      <header className="sticky top-0 z-10 bg-card border-b border-border shadow-sm">
        <div className="max-w-3xl mx-auto p-3 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/15 grid place-items-center text-primary font-bold">
            {session.name.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold truncate">{session.name}</p>
            <p className="text-xs text-muted-foreground truncate">{session.staff_role} · {session.restaurant_name}</p>
          </div>
          <Button size="sm" variant={isCheckedIn ? 'default' : 'outline'} onClick={handleToggleAttendance} disabled={busy === 'att'}>
            <Clock className="w-4 h-4 mr-1" />
            {isCheckedIn ? `${Math.floor(todayMin/60)}h ${todayMin%60}m` : 'Check In'}
          </Button>
          <Button size="sm" variant="ghost" onClick={toggleMute} title={muted ? 'Sound চালু করুন' : 'Sound বন্ধ করুন'}>
            {muted ? <VolumeX className="w-4 h-4 text-destructive" /> : <Volume2 className="w-4 h-4 text-primary" />}
          </Button>
          <Button size="sm" variant="ghost" onClick={logout}>
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <div className="max-w-3xl mx-auto p-3">
        {isLoading ? (
          <p className="text-center text-muted-foreground py-10">লোড হচ্ছে...</p>
        ) : (
          <Tabs defaultValue="orders" className="w-full">
            <TabsList className="w-full grid grid-cols-4 mb-3">
              <TabsTrigger value="orders" className="relative">
                Orders {unclaimed.length > 0 && <Badge className="ml-1 h-5 min-w-5 px-1 bg-primary">{unclaimed.length}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="calls" className="relative">
                Calls {calls.length > 0 && <Badge className="ml-1 h-5 min-w-5 px-1 bg-destructive">{calls.length}</Badge>}
              </TabsTrigger>
              <TabsTrigger value="team">Team</TabsTrigger>
              <TabsTrigger value="me">আমি</TabsTrigger>
            </TabsList>

            <TabsContent value="orders" className="space-y-4">
              {myOrders.length > 0 && (
                <section>
                  <h3 className="text-xs font-bold text-muted-foreground uppercase mb-2 px-1">আমার অর্ডার ({myOrders.length})</h3>
                  <div className="space-y-2">
                    {myOrders.map(o => <OrderCard key={o.id} order={o} mine onAction={handleAdvance} busy={busy === o.id} />)}
                  </div>
                </section>
              )}
              {posReadyOnly.length > 0 && (
                <section>
                  <h3 className="text-xs font-bold text-muted-foreground uppercase mb-2 px-1">POS Counter ({posReadyOnly.length})</h3>
                  <div className="space-y-2">
                    {posReadyOnly.map(o => <OrderCard key={o.id} order={o} mine onAction={handleAdvance} busy={busy === o.id} />)}
                  </div>
                </section>
              )}
              <section>
                <h3 className="text-xs font-bold text-muted-foreground uppercase mb-2 px-1 flex items-center gap-1">
                  <Hand className="w-3 h-3" /> ক্লেইম করার জন্য ({unclaimed.length})
                </h3>
                {unclaimed.length === 0 ? (
                  <Card className="p-6 text-center text-sm text-muted-foreground">কোনো নতুন অর্ডার নেই</Card>
                ) : (
                  <div className="space-y-2">
                    {unclaimed.map(o => <OrderCard key={o.id} order={o} onAction={handleClaim} actionLabel="✋ আমি নেবো" busy={busy === o.id} />)}
                  </div>
                )}
              </section>
              {otherTaken.length > 0 && (
                <section>
                  <h3 className="text-xs font-bold text-muted-foreground uppercase mb-2 px-1">অন্যরা নিয়েছে ({otherTaken.length})</h3>
                  <div className="space-y-2">
                    {otherTaken.map(o => <OrderCard key={o.id} order={o} readonly />)}
                  </div>
                </section>
              )}
            </TabsContent>

            <TabsContent value="calls" className="space-y-2">
              {calls.length === 0 ? (
                <Card className="p-10 text-center text-muted-foreground">
                  <Bell className="w-8 h-8 mx-auto mb-2 opacity-30" /> কোনো ডাক নেই
                </Card>
              ) : (
                calls.map(c => (
                  <Card key={c.id} className="p-4 border-2 border-destructive/50 bg-destructive/5">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-destructive/20 grid place-items-center">
                        <Bell className="w-6 h-6 text-destructive animate-pulse" />
                      </div>
                      <div className="flex-1">
                        <p className="font-extrabold text-lg">Table {c.table_number}</p>
                        <p className="text-xs text-muted-foreground">{new Date(c.created_at).toLocaleTimeString()}</p>
                      </div>
                      <Button size="sm" onClick={() => handleDismissCall(c.id)} disabled={busy === c.id}>✓ Done</Button>
                    </div>
                  </Card>
                ))
              )}
            </TabsContent>

            <TabsContent value="team">
              <ColleaguesList />
            </TabsContent>

            <TabsContent value="me" className="space-y-3">
              <Card className="p-5">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-14 h-14 rounded-full bg-primary/15 grid place-items-center text-primary text-xl font-bold">
                    {session.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-bold text-lg">{session.name}</p>
                    <p className="text-sm text-muted-foreground">{session.staff_role}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-muted/50 rounded-lg p-3">
                    <p className="text-xs text-muted-foreground">আজকের সময়</p>
                    <p className="text-lg font-extrabold">{Math.floor(todayMin/60)}h {todayMin%60}m</p>
                  </div>
                  <div className="bg-muted/50 rounded-lg p-3">
                    <p className="text-xs text-muted-foreground">স্ট্যাটাস</p>
                    <p className="text-lg font-extrabold">{isCheckedIn ? '🟢 অন-ডিউটি' : '⚪ অফ'}</p>
                  </div>
                </div>
                <Button className="w-full mt-4" variant={isCheckedIn ? 'destructive' : 'default'} onClick={handleToggleAttendance} disabled={busy === 'att'}>
                  <Clock className="w-4 h-4 mr-2" />
                  {isCheckedIn ? 'Check Out' : 'Check In'}
                </Button>
              </Card>
              <MyTipsCard staffId={session.staff_id} restaurantId={session.restaurant_id} />
              <Card className="p-4 text-xs text-muted-foreground flex items-center gap-2">
                <Volume2 className="w-4 h-4" />
                বাংলা ভয়েস অ্যালার্ট চালু — নতুন অর্ডার ও টেবিল ডাক শুনতে পাবেন
              </Card>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
};

const MyTipsCard = ({ staffId, restaurantId }: { staffId: string; restaurantId: string }) => {
  const { data, isLoading } = useMyTipWallet(staffId, restaurantId, 5);
  if (isLoading || !data) return null;
  const { wallet, transactions } = data;
  const fmt = (n: number) => `৳${Number(n).toFixed(0)}`;
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 rounded-full bg-primary/15 grid place-items-center text-primary">
          <Heart className="w-4 h-4" />
        </div>
        <div>
          <p className="font-bold text-sm">💝 আমার Tip</p>
          <p className="text-[11px] text-muted-foreground">কাস্টমার থেকে পাওয়া · মালিক payout করলে কেটে যায়</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 mb-3">
        <div className="rounded-lg bg-primary/10 p-2.5 text-center">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">বকেয়া</p>
          <p className="text-base font-extrabold text-primary">{fmt(wallet.balance)}</p>
        </div>
        <div className="rounded-lg bg-muted p-2.5 text-center">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">মোট আয়</p>
          <p className="text-base font-extrabold">{fmt(wallet.total_earned)}</p>
        </div>
        <div className="rounded-lg bg-muted p-2.5 text-center">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">পরিশোধ</p>
          <p className="text-base font-extrabold">{fmt(wallet.total_paid_out)}</p>
        </div>
      </div>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-1.5 px-1">সাম্প্রতিক হিসাব</p>
        {transactions.length === 0 ? (
          <p className="text-xs text-muted-foreground text-center py-3">এখনও কোনো লেনদেন নেই</p>
        ) : (
          <div className="space-y-1.5">
            {transactions.map((t) => {
              const isPayout = t.type === 'payout';
              const who = t.customer_name || t.customer_phone;
              return (
                <div key={t.id} className="flex items-center justify-between rounded-md bg-muted/40 px-2.5 py-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate">
                      {isPayout ? '💸 মালিক payout' : `💝 ${who ? who : 'Customer'} টিপ দিয়েছে`}
                    </p>
                    <p className="text-[10px] text-muted-foreground truncate">
                      {new Date(t.created_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      {t.customer_phone && !isPayout ? ` · ${t.customer_phone}` : ''}
                      {t.note ? ` · ${t.note}` : ''}
                    </p>
                  </div>
                  <p className={`text-sm font-extrabold tabular-nums shrink-0 ${isPayout ? 'text-destructive' : 'text-primary'}`}>
                    {isPayout ? '−' : '+'}{fmt(Number(t.amount))}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
};

const ColleaguesList = () => {
  const { session } = useStaffSession();
  const [list, setList] = useState<{ id: string; name: string; staff_role: string }[] | null>(null);
  useEffect(() => {
    if (!session) { setList([]); return; }
    (supabase as any)
      .rpc('staff_list_colleagues', { _staff_id: session.staff_id, _pin: session.pin })
      .then(({ data }: any) => setList(data || []));
  }, [session?.staff_id, session?.pin]);
  if (list === null) return <p className="text-center text-muted-foreground py-6 text-sm">লোড হচ্ছে...</p>;
  if (list.length === 0) return <Card className="p-6 text-center text-muted-foreground"><Users className="w-6 h-6 mx-auto mb-2 opacity-40" />কোনো সহকর্মী নেই</Card>;
  return (
    <div className="space-y-2">
      {list.map(c => (
        <Card key={c.id} className="p-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-primary/15 grid place-items-center text-primary font-bold text-sm">
            {c.name.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1">
            <p className="font-bold text-sm">{c.name}</p>
            <p className="text-xs text-muted-foreground">{ROLE_LABEL[c.staff_role] || c.staff_role}</p>
          </div>
        </Card>
      ))}
    </div>
  );
};

const OrderCard = ({ order, mine, readonly, onAction, actionLabel, busy }: {
  order: StaffOrder; mine?: boolean; readonly?: boolean;
  onAction?: (o: StaffOrder) => void; actionLabel?: string; busy?: boolean;
}) => {
  const nx = getNextStatus(order);
  const isTakeaway = order.order_type === 'pre_order_takeaway';
  const isPOS = order.source === 'pos';
  const isBooking = order.source === 'booking' || order.source === 'reservation';
  return (
    <Card className={`p-3 ${mine ? 'border-2 border-primary' : ''} ${isTakeaway ? 'border-l-4 border-l-orange-500' : ''}`}>
      <div className="flex items-start justify-between mb-2">
        <div>
          {isPOS ? (
            <p className="font-bold flex items-center gap-1">🧾 POS Counter · {order.customer_name}</p>
          ) : isBooking ? (
            <p className="font-bold flex items-center gap-1">📅 Booking · Table {order.table_number} · {order.customer_name}</p>
          ) : isTakeaway ? (
            <p className="font-bold flex items-center gap-1">
              <span className="text-orange-600 dark:text-orange-400">🥡 Takeaway{order.pickup_code ? ` #${order.pickup_code}` : ''}</span>
              <span className="text-muted-foreground">·</span> {order.customer_name}
            </p>
          ) : (
            <p className="font-bold">🍽️ Table {order.table_number} · {order.customer_name}</p>
          )}
          <p className="text-xs text-muted-foreground">{new Date(order.created_at).toLocaleTimeString()}</p>
          {readonly && order.assigned_staff_name && (
            <p className="text-xs text-primary font-medium mt-0.5">👤 {order.assigned_staff_name}</p>
          )}
        </div>
        <Badge className={statusColor[order.status]}>{order.status}</Badge>
      </div>
      <div className="text-sm text-muted-foreground space-y-0.5 mb-2">
        {order.order_items.slice(0, 3).map(it => (
          <div key={it.id} className="flex justify-between">
            <span className="truncate">{it.name}</span><span className="font-medium">×{it.quantity}</span>
          </div>
        ))}
        {order.order_items.length > 3 && <p className="text-xs italic">+{order.order_items.length - 3} আরো</p>}
        <div className="flex justify-between pt-1 border-t border-border font-bold text-foreground">
          <span>মোট</span><span>৳{Number(order.total).toFixed(0)}</span>
        </div>
      </div>
      {!readonly && onAction && (
        mine && nx ? (
          <Button size="sm" className="w-full" onClick={() => onAction(order)} disabled={busy}>
            {nextLabel[nx]} →
          </Button>
        ) : actionLabel ? (
          <Button size="sm" className="w-full" onClick={() => onAction(order)} disabled={busy}>
            {actionLabel}
          </Button>
        ) : null
      )}
    </Card>
  );
};

export default StaffDashboard;
