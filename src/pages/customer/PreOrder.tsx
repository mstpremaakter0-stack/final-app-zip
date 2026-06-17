import { RestaurantTrackingLoader } from '@/components/RestaurantTrackingLoader';
import { useState, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { imgThumb } from '@/lib/imageTransform';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Badge } from '@/components/ui/badge';
import { useCustomerCart, CustomerMenuItem } from '@/lib/customerCart';
import { toast } from '@/hooks/use-toast';
import { Plus, Minus, Clock, MapPin, Package, ArrowLeft, ShoppingCart } from 'lucide-react';
import { getDeviceId } from '@/lib/customerDevice';

const minScheduleString = (leadMinutes: number) => {
  const d = new Date(Date.now() + leadMinutes * 60_000);
  d.setSeconds(0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

type PreOrderSnapshot = {
  orderId: string;
  customerName: string;
  customerPhone: string;
  orderType: 'pre_order_dinein' | 'pre_order_takeaway';
  tableNumber: number;
  scheduledAt: string;
  paymentMethod: 'bkash' | 'nagad';
  paymentStatus: 'paid_pending_verify';
  total: number;
  pickupCode: string | null;
  items: Array<{ id: string; name: string; quantity: number; price: number }>;
};

const getPreOrderSnapshotKey = (orderId: string) => `flavor_preorder_confirm_${orderId}`;

const PreOrder = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { items, addItem, updateQuantity, getTotal, clear, customerName, setCustomerName } = useCustomerCart();

  const [step, setStep] = useState<'menu' | 'checkout'>('menu');
  const [orderType, setOrderType] = useState<'pre_order_dinein' | 'pre_order_takeaway'>('pre_order_takeaway');
  const [tableNumber, setTableNumber] = useState<number>(1);
  const [scheduledAt, setScheduledAt] = useState('');
  const [phone, setPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'bkash' | 'nagad'>('bkash');
  const [trxId, setTrxId] = useState('');
  const [senderNum, setSenderNum] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: restaurant } = useQuery({
    queryKey: ['public-restaurant', slug],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from('restaurants_public')
        .select('id, name, slug, primary_color, logo_url, banner_url, tagline, address, preorder_enabled, preorder_lead_minutes, fb_pixel_id, ga_measurement_id')
        .eq('slug', slug!).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const { data: pay } = await (supabase as any).rpc('get_restaurant_payment_info', { _slug: slug });
      const payInfo = Array.isArray(pay) ? pay[0] : pay;
      return { ...data, bkash_number: payInfo?.bkash_number ?? null, nagad_number: payInfo?.nagad_number ?? null } as any;
    },
  });

  const { data: menu = [] } = useQuery({
    queryKey: ['public-menu', restaurant?.id],
    enabled: !!restaurant?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('menu_items')
        .select('id, restaurant_id, name, name_bn, description, price, category, image, is_available, is_hot_deal, meal_periods, weather_tags')
        .eq('restaurant_id', restaurant!.id).eq('is_available', true).order('category');
      if (error) throw error;
      return data as CustomerMenuItem[];
    },
  });

  const { data: tables = [] } = useQuery({
    queryKey: ['public-tables', restaurant?.id],
    enabled: !!restaurant?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('restaurant_tables').select('table_number')
        .eq('restaurant_id', restaurant!.id).order('table_number');
      if (error) throw error;
      return data;
    },
  });

  const grouped = useMemo(() => {
    const m: Record<string, CustomerMenuItem[]> = {};
    menu.forEach((it) => { (m[it.category] ||= []).push(it); });
    return m;
  }, [menu]);

  const qtyOf = (id: string) => items.filter((i) => i.id === id).reduce((s, i) => s + i.quantity, 0);
  const lineIdOf = (id: string) => items.find((i) => i.id === id && i.addons.length === 0 && !i.note)?.cart_line_id;
  const minSched = minScheduleString(restaurant?.preorder_lead_minutes ?? 30);

  if (!restaurant) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">{t('preorder.loading')}</div>;
  }

  if (!restaurant.preorder_enabled) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-3">
        <Package className="w-12 h-12 text-muted-foreground" />
        <p className="font-bold">{t('preorder.notEnabled')}</p>
        <Button onClick={() => navigate(`/r/${slug}/t/1`)}>{t('preorder.goToMenu')}</Button>
      </div>
    );
  }

  const placeOrder = async () => {
    if (!customerName.trim()) { toast({ title: t('preorder.needName'), variant: 'destructive' }); return; }
    if (items.length === 0) { toast({ title: t('preorder.cartEmpty'), variant: 'destructive' }); return; }
    if (!scheduledAt) { toast({ title: t('preorder.needTime'), variant: 'destructive' }); return; }
    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      toast({ title: t('preorder.needPhone'), variant: 'destructive' }); return;
    }
    if (!trxId.trim() || !senderNum.trim()) {
      toast({ title: t('preorder.needTrx'), description: t('preorder.needTrxDesc'), variant: 'destructive' }); return;
    }

    const sched = new Date(scheduledAt);
    if (sched.getTime() < Date.now() + (restaurant.preorder_lead_minutes ?? 30) * 60_000 - 60_000) {
      toast({ title: t('preorder.minLeadMsg', { min: restaurant.preorder_lead_minutes }), variant: 'destructive' });
      return;
    }

    setSubmitting(true);
    try {
      const deviceId = getDeviceId();
      const total = getTotal();
      const paymentStatus = 'paid_pending_verify' as const;
      const orderId = crypto.randomUUID();
      const pickupCode = orderType === 'pre_order_takeaway'
        ? `T${Math.floor(100000 + Math.random() * 900000)}`
        : null;

      const { sanitizeName, sanitizePhone } = await import('@/lib/sanitize');
      const sanitizedName = sanitizeName(customerName);
      const sanitizedPhone = sanitizePhone(phone);

      const payload = {
        id: orderId,
        restaurant_id: restaurant.id,
        customer_name: sanitizedName,
        customer_phone: sanitizedPhone,
        table_number: orderType === 'pre_order_dinein' ? tableNumber : 0,
        total,
        device_id: deviceId,
        order_type: orderType,
        scheduled_at: sched.toISOString(),
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        payment_trx_id: trxId,
        payment_sender_number: senderNum,
        pickup_code: pickupCode,
      };
      const orderItems = items.map((it) => ({
        menu_item_id: it.id, name: it.name, price: it.price, quantity: it.quantity,
      }));

      const { data: rpcRes, error: rpcErr } = await (supabase as any).rpc('place_preorder', {
        _payload: payload,
        _items: orderItems,
      });
      if (rpcErr) throw rpcErr;
      if (!rpcRes?.success) throw new Error(rpcRes?.error || 'Order failed');

      const snapshot: PreOrderSnapshot = {
        orderId,
        customerName: sanitizedName,
        customerPhone: sanitizedPhone,
        orderType,
        tableNumber: orderType === 'pre_order_dinein' ? tableNumber : 0,
        scheduledAt: sched.toISOString(),
        paymentMethod,
        paymentStatus,
        total,
        pickupCode,
        items: items.map((it) => ({ id: it.id, name: it.name, quantity: it.quantity, price: it.price })),
      };
      try {
        sessionStorage.setItem(getPreOrderSnapshotKey(orderId), JSON.stringify(snapshot));
      } catch {
        /* ignore */
      }

      try {
        const { trackPurchase } = await import('@/lib/trackingEvents');
        trackPurchase((restaurant as any)?.fb_pixel_id ?? null, (restaurant as any)?.ga_measurement_id ?? null, {
          value: total, orderId,
        });
      } catch { /* ignore */ }

      clear();
      navigate(`/r/${slug}/preorder/confirm/${orderId}`);
    } catch (e) {
      toast({ title: t('preorder.errorTitle'), description: (e as Error).message, variant: 'destructive' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pb-32">
      <RestaurantTrackingLoader restaurantId={(restaurant as any)?.id} />
      <header className="sticky top-0 z-20 bg-background/95 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <Link to={`/r/${slug}/t/1`}><ArrowLeft className="w-5 h-5" /></Link>
        <div className="flex-1">
          <h1 className="font-extrabold">{restaurant.name}</h1>
          <p className="text-xs text-muted-foreground">{t('preorder.subHeader')}</p>
        </div>
        {step === 'menu' && items.length > 0 && (
          <Button size="sm" onClick={() => setStep('checkout')} className="gap-2">
            <ShoppingCart className="w-4 h-4" /> {items.length}
          </Button>
        )}
      </header>

      {step === 'menu' ? (
        <div className="p-4 space-y-6 max-w-2xl mx-auto">
          <Card className="p-4 bg-primary/5 border-primary/20">
            <div className="flex gap-3">
              <Package className="w-5 h-5 text-primary mt-0.5 shrink-0" />
              <div className="text-sm">
                <p className="font-bold mb-1">{t('preorder.howItWorks')}</p>
                <p className="text-muted-foreground">{t('preorder.howItWorksDesc')}</p>
              </div>
            </div>
          </Card>

          {Object.entries(grouped).map(([cat, list]) => (
            <div key={cat}>
              <h2 className="font-extrabold text-lg mb-2">{cat}</h2>
              <div className="space-y-2">
                {list.map((it) => {
                  const q = qtyOf(it.id);
                  return (
                    <Card key={it.id} className="p-3 flex gap-3">
                      {it.image && <img src={imgThumb(it.image)} alt={it.name} loading="lazy" className="w-16 h-16 rounded-lg object-cover" />}
                      <div className="flex-1 min-w-0">
                        <p className="font-bold truncate">{it.name}</p>
                        {it.description && <p className="text-xs text-muted-foreground line-clamp-1">{it.description}</p>}
                        <p className="font-bold text-primary mt-1">৳{it.price}</p>
                      </div>
                      {q === 0 ? (
                        <Button size="sm" onClick={() => addItem(it)} className="self-center">{t('preorder.addBtn')}</Button>
                      ) : (
                        <div className="flex items-center gap-2 self-center">
                          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => { const lid = lineIdOf(it.id); if (lid) updateQuantity(lid, q - 1); }}><Minus className="w-3 h-3" /></Button>
                          <span className="font-bold w-5 text-center">{q}</span>
                          <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => { const lid = lineIdOf(it.id); if (lid) updateQuantity(lid, q + 1); else addItem(it); }}><Plus className="w-3 h-3" /></Button>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}

          {items.length > 0 && (
            <div className="fixed bottom-0 left-0 right-0 p-4 bg-background border-t border-border">
              <div className="max-w-2xl mx-auto">
                <Button className="w-full h-12 font-bold gap-2" onClick={() => setStep('checkout')}>
                  {t('preorder.checkoutBtn', { total: getTotal(), count: items.length })}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 space-y-4 max-w-xl mx-auto">
          <Button variant="ghost" size="sm" onClick={() => setStep('menu')}><ArrowLeft className="w-4 h-4 mr-1" /> {t('preorder.backToMenu')}</Button>

          <Card className="p-4 space-y-3">
            <h3 className="font-bold">{t('preorder.yourInfo')}</h3>
            <div>
              <Label>{t('preorder.name')} *</Label>
              <Input value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder={t('preorder.namePh')} />
            </div>
            <div>
              <Label>{t('preorder.phone')} *</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" inputMode="numeric" />
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <h3 className="font-bold">{t('preorder.orderType')}</h3>
            <RadioGroup value={orderType} onValueChange={(v: 'pre_order_dinein' | 'pre_order_takeaway') => setOrderType(v)}>
              <Label className="flex items-start gap-3 p-3 border rounded-lg cursor-pointer">
                <RadioGroupItem value="pre_order_takeaway" />
                <div className="flex-1">
                  <p className="font-bold flex items-center gap-2"><Package className="w-4 h-4" /> {t('preorder.takeaway')}</p>
                  <p className="text-xs text-muted-foreground">{t('preorder.takeawayDesc')}</p>
                </div>
              </Label>
              <Label className="flex items-start gap-3 p-3 border rounded-lg cursor-pointer">
                <RadioGroupItem value="pre_order_dinein" />
                <div className="flex-1">
                  <p className="font-bold flex items-center gap-2"><MapPin className="w-4 h-4" /> {t('preorder.dinein')}</p>
                  <p className="text-xs text-muted-foreground">{t('preorder.dineinDesc')}</p>
                </div>
              </Label>
            </RadioGroup>

            {orderType === 'pre_order_dinein' && (
              <div>
                <Label>{t('preorder.tableNumber')}</Label>
                <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={tableNumber} onChange={(e) => setTableNumber(Number(e.target.value))}>
                  {tables.map((tbl) => <option key={tbl.table_number} value={tbl.table_number}>{t('preorder.table')} {tbl.table_number}</option>)}
                </select>
              </div>
            )}

            <div>
              <Label className="flex items-center gap-1"><Clock className="w-3 h-3" /> {orderType === 'pre_order_takeaway' ? t('preorder.pickupTimeLabel') : t('preorder.arrivalTimeLabel')} *</Label>
              <Input type="datetime-local" value={scheduledAt} min={minSched} onChange={(e) => setScheduledAt(e.target.value)} />
              <p className="text-xs text-muted-foreground mt-1">{t('preorder.leadHint', { min: restaurant.preorder_lead_minutes })}</p>
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <h3 className="font-bold">{t('preorder.payment')}</h3>
            <RadioGroup value={paymentMethod} onValueChange={(v: 'bkash' | 'nagad') => setPaymentMethod(v)}>
              {restaurant.bkash_number && (
                <Label className="flex items-center gap-3 p-3 border rounded-lg cursor-pointer">
                  <RadioGroupItem value="bkash" />
                  <div className="flex-1">
                    <p className="font-bold">bKash</p>
                    <p className="text-xs">{t('preorder.sendMoney')}: <span className="font-mono font-bold">{restaurant.bkash_number}</span></p>
                  </div>
                </Label>
              )}
              {restaurant.nagad_number && (
                <Label className="flex items-center gap-3 p-3 border rounded-lg cursor-pointer">
                  <RadioGroupItem value="nagad" />
                  <div className="flex-1">
                    <p className="font-bold">Nagad</p>
                    <p className="text-xs">{t('preorder.sendMoney')}: <span className="font-mono font-bold">{restaurant.nagad_number}</span></p>
                  </div>
                </Label>
              )}
            </RadioGroup>

            {!restaurant.bkash_number && !restaurant.nagad_number && (
              <p className="text-xs text-destructive">{t('preorder.noPayNumbers')}</p>
            )}
            {(restaurant.bkash_number || restaurant.nagad_number) && (
              <div className="space-y-2 p-3 bg-primary/5 rounded-lg">
                <p className="text-xs font-bold">{t('preorder.sendInstructions', { amount: getTotal() })}</p>
                <div>
                  <Label className="text-xs">{paymentMethod === 'bkash' ? t('preorder.yourBkashNum') : t('preorder.yourNagadNum')}</Label>
                  <Input value={senderNum} onChange={(e) => setSenderNum(e.target.value)} placeholder="01XXXXXXXXX" />
                </div>
                <div>
                  <Label className="text-xs">{t('preorder.trxId')}</Label>
                  <Input value={trxId} onChange={(e) => setTrxId(e.target.value)} placeholder="9F8H7G6..." />
                </div>
                <p className="text-xs text-muted-foreground">{t('preorder.ownerVerifyHint')}</p>
              </div>
            )}
          </Card>

          <Card className="p-4 space-y-2">
            <h3 className="font-bold">{t('preorder.summary')}</h3>
            {items.map((it) => (
              <div key={it.id} className="flex justify-between text-sm">
                <span>{it.name} × {it.quantity}</span>
                <span>৳{it.price * it.quantity}</span>
              </div>
            ))}
            <div className="flex justify-between font-bold pt-2 border-t">
              <span>{t('preorder.total')}</span><span>৳{getTotal()}</span>
            </div>
          </Card>

          {(!trxId.trim() || !senderNum.trim()) && (restaurant.bkash_number || restaurant.nagad_number) && (
            <p className="text-xs text-destructive text-center">{t('preorder.payWarning')}</p>
          )}
          <Button className="w-full h-12 font-bold" onClick={placeOrder} disabled={submitting}>
            {submitting ? t('preorder.submitting') : `${t('preorder.confirmOrder')} · ৳${getTotal()}`}
          </Button>
        </div>
      )}
    </div>
  );
};

export default PreOrder;
