import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, Plus, Minus, Trash2, ShoppingCart, Wifi, WifiOff, Loader2, Receipt, Heart, Lock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useStaffList } from '@/hooks/useStaff';
import { useCreatePOSSale, useRecentPOSSales, POSSaleItem } from '@/hooks/usePOS';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { useOpenShift } from '@/hooks/useCashShifts';
import { cn } from '@/lib/utils';
import { useTranslation } from 'react-i18next';

interface CartLine extends POSSaleItem {
  key: string;
}

const POS = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: staff = [] } = useStaffList(restaurant?.id);
  const create = useCreatePOSSale(restaurant?.id);
  const { data: recent = [] } = useRecentPOSSales(restaurant?.id, 10);
  const { online, pending, syncing, flush } = useOfflineSync();
  const { data: openShift } = useOpenShift(restaurant?.id);

  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [discount, setDiscount] = useState(0);
  const [tipAmount, setTipAmount] = useState(0);
  const [tipStaffId, setTipStaffId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [note, setNote] = useState('');
  const [recordedByStaff, setRecordedByStaff] = useState<string>('');

  const { data: menu = [] } = useQuery({
    queryKey: ['pos-menu', restaurant?.id],
    enabled: !!restaurant?.id,
    queryFn: async () => {
      const { data } = await supabase
        .from('menu_items')
        .select('id, name, price, category, is_available')
        .eq('restaurant_id', restaurant!.id)
        .eq('is_available', true)
        .order('category');
      return data ?? [];
    },
  });

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return menu.filter((m: any) => !q || m.name.toLowerCase().includes(q));
  }, [menu, search]);

  const addToCart = (item: any) => {
    setCart((c) => {
      const existing = c.find((l) => l.menu_item_id === item.id);
      if (existing) return c.map((l) => (l.key === existing.key ? { ...l, quantity: l.quantity + 1 } : l));
      return [...c, { key: crypto.randomUUID(), menu_item_id: item.id, name: item.name, price: Number(item.price), quantity: 1 }];
    });
  };

  const updateQty = (key: string, qty: number) => {
    if (qty <= 0) setCart((c) => c.filter((l) => l.key !== key));
    else setCart((c) => c.map((l) => (l.key === key ? { ...l, quantity: qty } : l)));
  };

  const subtotal = cart.reduce((s, l) => s + l.price * l.quantity, 0);
  const total = Math.max(0, subtotal - discount) + tipAmount;

  const reset = () => {
    setCart([]); setDiscount(0); setTipAmount(0); setTipStaffId(''); setCustomerName(''); setCustomerPhone(''); setNote('');
  };

  const handleCheckout = async () => {
    if (!restaurant?.id || cart.length === 0 || !openShift) return;
    await create.mutateAsync({
      restaurant_id: restaurant.id,
      recorded_by_staff_id: recordedByStaff || null,
      items: cart.map(({ key, ...rest }) => rest),
      discount,
      tip_amount: tipAmount,
      tip_staff_id: tipAmount > 0 ? tipStaffId || null : null,
      payment_method: paymentMethod,
      customer_name: customerName,
      customer_phone: customerPhone,
      note,
    });
    reset();
  };

  const waiters = staff.filter((s) => s.is_active);

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Receipt className="w-6 h-6 text-primary" />
            {t('owner.posTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('ownerPOS.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn('flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full',
            online ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400')}>
            {online ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {online ? t('ownerPOS.online') : t('ownerPOS.offline')}
          </span>
          {pending > 0 && (
            <Button size="sm" variant="outline" onClick={flush} disabled={syncing} className="gap-1">
              {syncing ? <Loader2 className="w-3 h-3 animate-spin" /> : '↻'} {t('ownerPOS.pendingSync', { count: pending })}
            </Button>
          )}
        </div>
      </div>

      {!openShift && (
        <Card className="p-6 border-2 border-dashed border-amber-500/50 bg-amber-500/5 text-center space-y-3">
          <Lock className="w-10 h-10 mx-auto text-amber-600" />
          <h2 className="font-extrabold text-lg">{t('ownerPOS.shiftClosedTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('ownerPOS.shiftClosedDesc')}</p>
          <Button asChild className="font-bold">
            <Link to="/owner/cash-register">{t('ownerPOS.goCashRegister')}</Link>
          </Button>
        </Card>
      )}

      <div className="grid lg:grid-cols-[1fr,400px] gap-4">
        {/* Menu */}
        <Card className="p-3">
          <div className="relative mb-3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('ownerPOS.searchMenu')} className="pl-9" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[60vh] overflow-y-auto">
            {filtered.map((m: any) => (
              <button key={m.id} onClick={() => addToCart(m)} className="text-left p-2.5 rounded-lg border hover:border-primary hover:bg-primary/5 transition-colors">
                <p className="font-bold text-sm truncate">{m.name}</p>
                <p className="text-xs text-muted-foreground">{m.category}</p>
                <p className="font-extrabold text-primary text-sm mt-1">৳{Number(m.price).toFixed(2)}</p>
              </button>
            ))}
            {filtered.length === 0 && <p className="text-sm text-muted-foreground col-span-full text-center py-6">{t('ownerPOS.noItemFound')}</p>}
          </div>
        </Card>

        {/* Cart */}
        <Card className="p-3 space-y-3 h-fit lg:sticky lg:top-20">
          <div className="flex items-center justify-between">
            <p className="font-bold flex items-center gap-2"><ShoppingCart className="w-4 h-4" /> {t('ownerPOS.cart')} ({cart.length})</p>
            {cart.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setCart([])}>
                <Trash2 className="w-3 h-3" />
              </Button>
            )}
          </div>
          {cart.length === 0 && <p className="text-xs text-muted-foreground text-center py-6">{t('ownerPOS.selectFromMenu')}</p>}
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {cart.map((l) => (
              <div key={l.key} className="flex items-center gap-2 text-sm">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{l.name}</p>
                  <p className="text-xs text-muted-foreground">৳{l.price.toFixed(2)} × {l.quantity}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => updateQty(l.key, l.quantity - 1)} className="w-6 h-6 rounded bg-secondary"><Minus className="w-3 h-3 mx-auto" /></button>
                  <span className="w-6 text-center font-bold">{l.quantity}</span>
                  <button onClick={() => updateQty(l.key, l.quantity + 1)} className="w-6 h-6 rounded bg-primary text-primary-foreground"><Plus className="w-3 h-3 mx-auto" /></button>
                </div>
              </div>
            ))}
          </div>

          {cart.length > 0 && (
            <>
              <div className="border-t pt-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs">{t('ownerPOS.discount')}</Label>
                    <Input type="number" value={discount || ''} onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)} className="h-8" />
                  </div>
                  <div>
                    <Label className="text-xs">{t('ownerPOS.tipAmount')}</Label>
                    <Input type="number" value={tipAmount || ''} onChange={(e) => setTipAmount(parseFloat(e.target.value) || 0)} className="h-8" />
                  </div>
                </div>
                {tipAmount > 0 && waiters.length > 0 && (
                  <div>
                    <Label className="text-xs flex items-center gap-1"><Heart className="w-3 h-3" /> {t('ownerPOS.tipRecipient')}</Label>
                    <Select value={tipStaffId} onValueChange={setTipStaffId}>
                      <SelectTrigger className="h-8"><SelectValue placeholder={t('ownerPOS.selectWaiter')} /></SelectTrigger>
                      <SelectContent>{waiters.map((w) => <SelectItem key={w.id} value={w.id}>{w.name} ({w.staff_role})</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}
                <div>
                  <Label className="text-xs">{t('ownerPOS.payment')}</Label>
                  <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                    <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cash">{t('ownerPOS.cash')}</SelectItem>
                      <SelectItem value="bkash">{t('ownerPOS.bkash')}</SelectItem>
                      <SelectItem value="nagad">{t('ownerPOS.nagad')}</SelectItem>
                      <SelectItem value="card">{t('ownerPOS.card')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {waiters.length > 0 && (
                  <div>
                    <Label className="text-xs">{t('ownerPOS.recordedBy')}</Label>
                    <Select value={recordedByStaff} onValueChange={setRecordedByStaff}>
                      <SelectTrigger className="h-8"><SelectValue placeholder={t('ownerPOS.optional')} /></SelectTrigger>
                      <SelectContent>{waiters.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                )}
                <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={t('ownerPOS.customerName')} className="h-8" />
                <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('ownerPOS.noteOptional')} rows={2} />
              </div>

              <div className="border-t pt-3 space-y-1 text-sm">
                <div className="flex justify-between"><span>{t('ownerPOS.subtotal')}</span><span>৳{subtotal.toFixed(2)}</span></div>
                {discount > 0 && <div className="flex justify-between text-destructive"><span>{t('ownerPOS.discountLine')}</span><span>-৳{discount.toFixed(2)}</span></div>}
                {tipAmount > 0 && <div className="flex justify-between text-primary"><span>{t('ownerPOS.tipLine')}</span><span>+৳{tipAmount.toFixed(2)}</span></div>}
                <div className="flex justify-between font-extrabold text-base pt-1 border-t"><span>{t('ownerPOS.total')}</span><span>৳{total.toFixed(2)}</span></div>
              </div>

              <Button onClick={handleCheckout} disabled={create.isPending || !openShift} className="w-full h-12 font-bold">
                {!openShift ? <><Lock className="w-4 h-4 mr-2" /> {t('ownerPOS.openShift')}</> : create.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : `${t('ownerPOS.recordSale')} — ৳${total.toFixed(2)}`}
              </Button>
            </>
          )}
        </Card>
      </div>

      {/* Recent sales */}
      {recent.length > 0 && (
        <Card className="p-4">
          <p className="font-bold mb-3">{t('ownerPOS.recentSales')}</p>
          <div className="space-y-2">
            {recent.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-3 text-sm border-b pb-2">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold truncate">{s.items?.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</p>
                  <p className="text-xs text-muted-foreground">{new Date(s.created_at).toLocaleString('bn-BD')} · {s.payment_method}</p>
                </div>
                <p className="font-bold">৳{Number(s.total).toFixed(2)}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
};

export default POS;
