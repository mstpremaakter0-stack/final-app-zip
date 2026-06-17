import { useState, useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import {
  useOnlineMenu, useUpdateMenuOnline, useOnlineOrders, useUpdateOnlineOrder,
  useUpdateRestaurantOnline,
} from '@/hooks/useOnlineDelivery';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { MapPin, Phone, Bike, Check, ChefHat, Package, Plus, Trash2, Upload, ImageIcon, Pencil, MessageCircle } from 'lucide-react';
import PickupVerifyDialog from '@/components/owner/PickupVerifyDialog';
import OrderChat from '@/components/shared/OrderChat';
import { maskPhone } from '@/lib/maskPhone';
import PixelEventsWidget from '@/components/owner/PixelEventsWidget';

async function uploadRestaurantAsset(file: File, restaurantId: string, kind: string): Promise<string> {
  if (file.size > 5 * 1024 * 1024) throw new Error('সর্বোচ্চ ৫MB');
  const ext = file.name.split('.').pop() || 'jpg';
  const path = `${restaurantId}/${kind}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('restaurant-assets').upload(path, file, { upsert: true });
  if (error) throw error;
  return supabase.storage.from('restaurant-assets').getPublicUrl(path).data.publicUrl;
}

const STATUS_FLOW = ['pending', 'confirmed', 'preparing', 'ready', 'picked_up', 'delivered'] as const;
const STATUS_LABEL: Record<string, string> = {
  pending: '⏳ অপেক্ষমাণ',
  confirmed: '✅ কনফার্ম',
  preparing: '👨‍🍳 তৈরি হচ্ছে',
  ready: '📦 প্রস্তুত',
  picked_up: '🛵 রাইডারের কাছে',
  delivered: '✅ ডেলিভার',
  cancelled: '❌ বাতিল',
};

export default function OnlineDelivery() {
  const { data: restaurant } = useOwnerRestaurant();
  const id = restaurant?.id;
  const qc = useQueryClient();

  // Realtime sync: restaurant settings + menu_items + coupons for this outlet
  useEffect(() => {
    if (!id) return;
    const ch = supabase
      .channel(`owner_online_sync_${id}_${Date.now()}_${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'restaurants', filter: `id=eq.${id}` },
        () => { qc.invalidateQueries({ queryKey: ['owner-restaurants'] }); qc.refetchQueries({ queryKey: ['owner-restaurants'] }); },
      )
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'menu_items', filter: `restaurant_id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ['online-menu', id] }),
      )
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'online_coupons', filter: `restaurant_id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ['owner-online-coupons', id] }),
      )
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'restaurant_admin_coupons', filter: `restaurant_id=eq.${id}` },
        () => qc.invalidateQueries({ queryKey: ['owner-online-coupons', id] }),
      )
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, qc]);

  return (
    <div className="container mx-auto p-4 space-y-4 pb-24">
      <div>
        <h1 className="text-2xl font-bold">🛵 অনলাইন ডেলিভারি</h1>
        <p className="text-sm text-muted-foreground">অনলাইন অর্ডার সেটিংস</p>
      </div>

      <OnlineMasterToggle restaurant={restaurant} />


      <Tabs defaultValue="orders" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="orders">📦 অর্ডার</TabsTrigger>
          <TabsTrigger value="menu">🍽️ মেনু</TabsTrigger>
          <TabsTrigger value="coupons">🎟️ কুপন</TabsTrigger>
          <TabsTrigger value="settings">⚙️ সেটিংস</TabsTrigger>
        </TabsList>

        <TabsContent value="orders"><OrdersTab restaurantId={id} /></TabsContent>
        <TabsContent value="menu"><MenuTab restaurantId={id} /></TabsContent>
        <TabsContent value="coupons"><OwnerCouponsTab restaurantId={id} /></TabsContent>
        <TabsContent value="settings"><SettingsTab restaurant={restaurant} /></TabsContent>
      </Tabs>
    </div>
  );
}

function OnlineMasterToggle({ restaurant }: { restaurant: any }) {
  const update = useUpdateRestaurantOnline();
  const enabled = !!restaurant?.online_enabled;
  if (!restaurant?.id) return null;
  const toggle = (next: boolean) => {
    update.mutate(
      { id: restaurant.id, patch: { online_enabled: next } },
      {
        onSuccess: () => toast.success(next ? '✅ অনলাইন অর্ডার চালু হয়েছে' : '⛔ অনলাইন অর্ডার বন্ধ হয়েছে'),
        onError: (e: any) => toast.error(e.message || 'Update failed'),
      },
    );
  };
  return (
    <Card className={`border-2 ${enabled ? 'border-green-500/40 bg-green-50/40 dark:bg-green-900/10' : 'border-red-500/40 bg-red-50/40 dark:bg-red-900/10'}`}>
      <CardContent className="p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-12 h-12 rounded-full grid place-items-center text-2xl ${enabled ? 'bg-green-500/15' : 'bg-red-500/15'}`}>
            {enabled ? '🟢' : '🔴'}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-base">
              {enabled ? 'অনলাইন অর্ডার চালু আছে' : 'অনলাইন অর্ডার বন্ধ আছে'}
            </div>
            <div className="text-xs text-muted-foreground">
              {enabled
                ? 'কাস্টমার অর্ডার দিতে পারছে'
                : 'কাস্টমার অর্ডার দিতে পারবে না'}
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <Switch checked={enabled} onCheckedChange={toggle} disabled={update.isPending} className="data-[state=checked]:bg-green-500" />
          <Badge variant={enabled ? 'default' : 'destructive'} className="text-[10px]">{enabled ? 'ON' : 'OFF'}</Badge>
        </div>
      </CardContent>
    </Card>
  );
}


type FulfillFilter = 'all' | 'delivery' | 'pickup' | 'preorder';

const FULFILL_LABEL: Record<string, { label: string; icon: string; cls: string }> = {
  delivery:           { label: 'ডেলিভারি',        icon: '🛵', cls: 'bg-blue-100 text-blue-700' },
  pickup:             { label: 'পিকআপ',           icon: '🛍️', cls: 'bg-purple-100 text-purple-700' },
  preorder_delivery:  { label: 'প্রি-অর্ডার (ডেলিভারি)', icon: '⏰', cls: 'bg-amber-100 text-amber-700' },
  preorder_pickup:    { label: 'প্রি-অর্ডার (পিকআপ)',   icon: '⏰', cls: 'bg-amber-100 text-amber-700' },
};

function OrdersTab({ restaurantId }: { restaurantId?: string }) {
  const { data: orders = [], isLoading } = useOnlineOrders(restaurantId);
  const updateOrder = useUpdateOnlineOrder();
  const [filter, setFilter] = useState<FulfillFilter>('all');
  const [visible, setVisible] = useState(10);
  useEffect(() => { setVisible(10); }, [filter]);

  const advance = async (o: any) => {
    const idx = STATUS_FLOW.indexOf(o.status);
    const next = STATUS_FLOW[idx + 1];
    if (!next) return;

    // ⚠️ Warn if marking delivered for a delivery order without an assigned rider
    const isDeliveryType = (o.fulfillment_type || 'delivery') === 'delivery' || o.fulfillment_type === 'preorder_delivery';
    if (next === 'delivered' && isDeliveryType && !o.rider_id) {
      if (!confirm('⚠️ এই অর্ডারে কোনো rider assign করা নেই।\n\nManual "Delivered" mark করলে rider earnings ও analytics-এ এটা track হবে না।\n\nতবুও continue করবেন?')) return;
    }


    // 🛰️ Rider GPS Verification: when marking delivered, verify rider location matches customer
    const isDelivery = (o.fulfillment_type || 'delivery') === 'delivery';
    if (next === 'delivered' && isDelivery && o.customer_lat && o.customer_lng) {
      const getPos = (): Promise<GeolocationPosition> => new Promise((resolve, reject) => {
        if (!navigator.geolocation) return reject(new Error('GPS not supported'));
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 });
      });
      const haversine = (lat1: number, lon1: number, lat2: number, lon2: number) => {
        const R = 6371000; const toRad = (d: number) => d * Math.PI / 180;
        const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*Math.sin(dLon/2)**2;
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
      };
      try {
        const pos = await getPos();
        const meters = haversine(pos.coords.latitude, pos.coords.longitude, Number(o.customer_lat), Number(o.customer_lng));
        if (meters > 300) {
          if (!confirm(`⚠️ GPS Verification ব্যর্থ!\n\nআপনি customer location থেকে ${Math.round(meters)}m দূরে।\n\nFake delivery হতে পারে। তবুও Delivered mark করবেন?`)) {
            toast.error('ডেলিভারি verify হয়নি — customer এর কাছে গিয়ে আবার চেষ্টা করুন');
            return;
          }
        } else {
          toast.success(`✅ GPS verified (${Math.round(meters)}m)`);
        }
        // Save rider GPS for audit
        updateOrder.mutate({ id: o.id, patch: { status: next, rider_lat: pos.coords.latitude, rider_lng: pos.coords.longitude, rider_location_updated_at: new Date().toISOString() } as any }, {
          onSuccess: () => toast.success(`স্ট্যাটাস আপডেট: ${STATUS_LABEL[next]}`),
        });
        return;
      } catch (err: any) {
        if (!confirm(`📍 GPS access পাওয়া যায়নি (${err.message || 'denied'})।\n\nGPS verification ছাড়াই Delivered mark করবেন?`)) return;
      }
    }

    updateOrder.mutate({ id: o.id, patch: { status: next } }, {
      onSuccess: () => toast.success(`স্ট্যাটাস আপডেট: ${STATUS_LABEL[next]}`),
    });
  };

  const cancel = (o: any) => {
    if (!confirm('অর্ডার বাতিল করতে চান?')) return;
    updateOrder.mutate({ id: o.id, patch: { status: 'cancelled' } });
  };

  const matchesFilter = (o: any) => {
    const ft = o.fulfillment_type || 'delivery';
    if (filter === 'all') return true;
    if (filter === 'preorder') return ft.startsWith('preorder');
    return ft === filter;
  };

  const filtered = (orders as any[]).filter(matchesFilter);
  const counts = {
    all: orders.length,
    delivery: (orders as any[]).filter((o) => (o.fulfillment_type || 'delivery') === 'delivery').length,
    pickup: (orders as any[]).filter((o) => o.fulfillment_type === 'pickup').length,
    preorder: (orders as any[]).filter((o) => (o.fulfillment_type || '').startsWith('preorder')).length,
  };

  if (isLoading) return <p className="p-4 text-sm text-muted-foreground">লোড হচ্ছে...</p>;

  const chips: { k: FulfillFilter; label: string }[] = [
    { k: 'all',      label: `সব (${counts.all})` },
    { k: 'delivery', label: `🛵 ডেলিভারি (${counts.delivery})` },
    { k: 'pickup',   label: `🛍️ পিকআপ (${counts.pickup})` },
    { k: 'preorder', label: `⏰ প্রি-অর্ডার (${counts.preorder})` },
  ];

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <PickupVerifyDialog restaurantId={restaurantId} />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {chips.map((c) => (
          <button
            key={c.k}
            onClick={() => setFilter(c.k)}
            className={`shrink-0 px-3 h-8 rounded-full text-xs font-bold border ${filter === c.k ? 'bg-primary text-primary-foreground border-primary' : 'bg-background text-muted-foreground border-border'}`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <Card><CardContent className="p-8 text-center text-muted-foreground">এই ফিল্টারে কোনো অর্ডার নেই</CardContent></Card>
      ) : filtered.slice(0, visible).map((o: any) => {
        const ft = o.fulfillment_type || 'delivery';
        const ftMeta = FULFILL_LABEL[ft] || FULFILL_LABEL.delivery;
        const isPickup = ft === 'pickup' || ft === 'preorder_pickup';
        const isPreorder = ft.startsWith('preorder');
        return (
          <Card key={o.id} className={o.status === 'pending' ? 'border-primary animate-pulse' : ''}>
            <CardHeader className="pb-2">
              <div className="flex justify-between items-start gap-2">
                <div className="min-w-0">
                  <CardTitle className="text-base flex items-center gap-2 flex-wrap">
                    {o.order_code}
                    {o.source === 'entry' && <Badge variant="secondary" className="text-[10px]">📋 এন্ট্রি</Badge>}
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${ftMeta.cls}`}>{ftMeta.icon} {ftMeta.label}</span>
                    {o.group_code && <span className="text-[10px] bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded">গ্রুপ · {o.group_code}</span>}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString('bn-BD')}</p>
                  {isPreorder && o.scheduled_for && (
                    <p className="text-xs font-bold text-amber-700">⏰ নির্ধারিত: {new Date(o.scheduled_for).toLocaleString('bn-BD')}</p>
                  )}
                </div>
                <Badge>{STATUS_LABEL[o.status]}</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5" /><strong>{o.customer_name}</strong> — <a href={`tel:${o.customer_phone}`} className="text-primary">{maskPhone(o.customer_phone)}</a></div>
              {isPickup ? (
                <div className="space-y-1">
                  <div className="flex items-start gap-2 text-purple-700 font-medium">
                    <MapPin className="h-3.5 w-3.5 mt-0.5" /><span>🛍️ কাস্টমার নিজেই পিকআপ করবেন</span>
                  </div>
                  {o.pickup_code && (
                    <div className="flex items-center justify-between bg-primary/10 border border-primary/30 rounded px-2 py-1">
                      <span className="text-[10px] font-bold text-primary">পিকআপ কোড</span>
                      <span className="font-mono font-black tracking-widest text-primary">{o.pickup_code}</span>
                      {o.pickup_verified_at && <span className="text-[10px] text-green-700 font-bold">✅ ভেরিফাইড</span>}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-2"><MapPin className="h-3.5 w-3.5 mt-0.5" /><span>{o.customer_address}</span></div>
              )}
              <div className="bg-muted/40 rounded p-2 space-y-0.5">
                {(o.items || []).map((it: any, i: number) => (
                  <div key={i} className="flex justify-between"><span>{it.name} × {it.qty}</span><span>৳{it.line_total}</span></div>
                ))}
              </div>
              <div className="flex justify-between text-xs"><span>Subtotal</span><span>৳{o.subtotal}</span></div>
              {!isPickup && (
                <div className="flex justify-between text-xs"><span>ডেলিভারি ({o.distance_km || 0}km)</span><span>৳{o.delivery_fee}</span></div>
              )}
              <div className="flex justify-between font-bold"><span>মোট</span><span>৳{o.total}</span></div>
              <div className="flex justify-between text-xs">
                <span>পেমেন্ট: {o.payment_method.toUpperCase()} {o.payment_trx_id ? `(${o.payment_trx_id})` : ''}</span>
                <span>প্ল্যাটফর্ম ফি: ৳{o.platform_fee}</span>
              </div>
              {o.notes && <div className="text-xs text-muted-foreground">📝 {o.notes}</div>}
              {(o.picked_up_at || o.delivered_at) && (
                <div className="text-xs text-muted-foreground space-y-0.5">
                  {o.picked_up_at && <div>🛵 Picked: {new Date(o.picked_up_at).toLocaleTimeString('bn-BD')}</div>}
                  {o.delivered_at && <div>✅ Delivered: {new Date(o.delivered_at).toLocaleTimeString('bn-BD')}</div>}
                </div>
              )}
              {o.status !== 'cancelled' && o.status !== 'delivered' && (
                <div className="flex gap-2 pt-2">
                  <Button size="sm" onClick={() => advance(o)} className="flex-1">
                    {o.status === 'pending' && <><Check className="h-3 w-3 mr-1" /> কনফার্ম</>}
                    {o.status === 'confirmed' && <><ChefHat className="h-3 w-3 mr-1" /> তৈরি শুরু</>}
                    {o.status === 'preparing' && <><Package className="h-3 w-3 mr-1" /> প্রস্তুত</>}
                    {o.status === 'ready' && (isPickup ? <><Check className="h-3 w-3 mr-1" /> পিকআপ সম্পন্ন</> : <><Bike className="h-3 w-3 mr-1" /> রাইডার পিকআপ</>)}
                    {o.status === 'picked_up' && <><Check className="h-3 w-3 mr-1" /> ডেলিভার্ড</>}
                  </Button>
                  <OrderChatButton order={o} />
                  <Button size="sm" variant="outline" onClick={() => cancel(o)}>বাতিল</Button>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
      {filtered.length > visible && (
        <div className="pt-2 flex justify-center">
          <Button variant="outline" size="sm" onClick={() => setVisible((v) => v + 10)}>
            আরও দেখুন ({filtered.length - visible})
          </Button>
        </div>
      )}
      {visible > 10 && filtered.length <= visible && filtered.length > 0 && (
        <div className="pt-2 flex justify-center">
          <Button variant="ghost" size="sm" onClick={() => setVisible(10)}>কম দেখুন</Button>
        </div>
      )}
    </div>
  );
}

function MenuTab({ restaurantId }: { restaurantId?: string }) {
  const { data: items = [], isLoading } = useOnlineMenu(restaurantId);
  const update = useUpdateMenuOnline();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<any | null>(null);
  const [adding, setAdding] = useState(false);
  const [visible, setVisible] = useState(10);

  const refresh = () => qc.invalidateQueries({ queryKey: ['online-menu', restaurantId] });

  const del = async (id: string) => {
    if (!confirm('এই আইটেমটি ডিলিট করতে চান?')) return;
    const { error } = await supabase.from('menu_items').delete().eq('id', id);
    if (error) return toast.error(error.message);
    toast.success('আইটেম ডিলিট হয়েছে');
    refresh();
  };

  if (isLoading) return <p className="p-4">লোড হচ্ছে...</p>;
  return (
    <Card>
      <CardHeader className="flex flex-row justify-between items-center">
        <CardTitle className="text-base">মেনু আইটেম</CardTitle>
        <Button size="sm" onClick={() => setAdding(true)}><Plus className="h-4 w-4 mr-1" /> নতুন আইটেম</Button>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.slice(0, visible).map((it: any) => (
          <div key={it.id} className="flex items-center gap-3 p-2 border rounded">
            {it.image ? (
              <img src={it.image} alt={it.name} className="w-14 h-14 rounded object-cover" loading="lazy" decoding="async"/>
            ) : (
              <div className="w-14 h-14 rounded bg-muted flex items-center justify-center"><ImageIcon className="h-5 w-5 text-muted-foreground" /></div>
            )}
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">{it.name_bn || it.name}</p>
              <p className="text-xs text-muted-foreground">নিয়মিত: ৳{it.price}</p>
            </div>
            <Input
              type="number"
              placeholder="অনলাইন দাম"
              className="w-24"
              defaultValue={it.online_price ?? ''}
              onBlur={(e) => {
                const v = e.target.value.trim();
                update.mutate({ id: it.id, patch: { online_price: v ? Number(v) : null } });
              }}
            />
            <Switch
              checked={it.is_online_enabled}
              onCheckedChange={(c) => update.mutate({ id: it.id, patch: { is_online_enabled: c } })}
            />
            <Button size="icon" variant="ghost" onClick={() => setEditing(it)}><Pencil className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" onClick={() => del(it.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
          </div>
        ))}
        {items.length > visible && (
          <div className="pt-2 flex justify-center">
            <Button variant="outline" size="sm" onClick={() => setVisible((v) => v + 10)}>
              আরও দেখুন ({items.length - visible})
            </Button>
          </div>
        )}
        {visible > 10 && items.length <= visible && items.length > 0 && (
          <div className="pt-2 flex justify-center">
            <Button variant="ghost" size="sm" onClick={() => setVisible(10)}>কম দেখুন</Button>
          </div>
        )}
        {items.length === 0 && <p className="text-sm text-muted-foreground">এখনো কোনো আইটেম নেই — উপরে "+ নতুন আইটেম" চাপুন</p>}
      </CardContent>

      {(editing || adding) && (
        <MenuItemDialog
          restaurantId={restaurantId!}
          item={editing}
          onClose={() => { setEditing(null); setAdding(false); refresh(); }}
        />
      )}
    </Card>
  );
}

function MenuItemDialog({ restaurantId, item, onClose }: { restaurantId: string; item: any | null; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '');
  const [price, setPrice] = useState(item?.price ?? '');
  const [category, setCategory] = useState(item?.category ?? 'Main Course');
  const [image, setImage] = useState<string | null>(item?.image ?? null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadRestaurantAsset(file, restaurantId, 'menu');
      setImage(url);
      toast.success('ছবি আপলোড হয়েছে');
    } catch (err: any) {
      toast.error(err.message);
    } finally { setUploading(false); }
  };

  const save = async () => {
    if (!name.trim() || !price) return toast.error('নাম ও দাম দিন');
    setSaving(true);
    const payload = {
      restaurant_id: restaurantId,
      name: name.trim(),
      price: Number(price),
      category,
      image,
      is_available: true,
      is_online_enabled: true,
    };
    const { error } = item
      ? await supabase.from('menu_items').update(payload).eq('id', item.id)
      : await supabase.from('menu_items').insert(payload);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(item ? 'আপডেট হয়েছে' : 'যোগ করা হয়েছে');
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{item ? 'আইটেম এডিট' : 'নতুন আইটেম'}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            {image ? (
              <img src={image} alt="" className="w-20 h-20 rounded object-cover" loading="lazy" decoding="async"/>
            ) : (
              <div className="w-20 h-20 rounded bg-muted flex items-center justify-center"><ImageIcon className="h-6 w-6 text-muted-foreground" /></div>
            )}
            <div>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={handleUpload} />
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
                <Upload className="h-4 w-4 mr-1" /> {uploading ? 'আপলোড...' : 'ছবি আপলোড'}
              </Button>
              <p className="text-[10px] text-muted-foreground mt-1">সর্বোচ্চ ৫MB</p>
            </div>
          </div>
          <div><Label>নাম</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label>দাম (৳)</Label><Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
            <div>
              <Label>ক্যাটেগরি</Label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {[
                  { v: 'food', l: '🍔 Food' },
                  { v: 'desserts', l: '🍰 Desserts' },
                  { v: 'grocery', l: '🛒 Grocery' },
                  { v: 'fruits', l: '🍎 Fruits' },
                  { v: 'pharmacy', l: '💊 Pharmacy' },
                  { v: 'tea', l: '☕ Tea Time' },
                  { v: 'combos', l: '🍕 Combos' },
                  { v: 'deals', l: '🎁 Deals' },
                  { v: 'flowers', l: '💐 Flowers' },
                ].map((c) => (
                  <option key={c.v} value={c.v}>{c.l}</option>
                ))}
              </select>
            </div>
          </div>
          <Button onClick={save} disabled={saving} className="w-full">{saving ? 'সেভ হচ্ছে...' : '💾 সেভ'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SettingsTab({ restaurant }: { restaurant: any }) {
  const update = useUpdateRestaurantOnline();
  const qc = useQueryClient();
  const [form, setForm] = useState<any>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);
  const r = form ?? restaurant;
  if (!r) return null;

  const set = (k: string, v: any) => setForm({ ...(form ?? restaurant), [k]: v });
  const saveInstant = async (patch: Record<string, any>, successMessage?: string) => {
    if (!restaurant?.id) return;
    const previous = form ?? restaurant;
    const hadUnsavedForm = !!form;
    setForm({ ...previous, ...patch });
    const { error } = await supabase.from('restaurants').update(patch as never).eq('id', restaurant.id);
    if (error) {
      setForm(previous);
      toast.error(error.message || 'সেভ ব্যর্থ');
      return;
    }
    toast.success(successMessage || 'সেটিংস সেভ হয়েছে');
    await qc.invalidateQueries({ queryKey: ['owner-restaurants'] });
    await qc.refetchQueries({ queryKey: ['owner-restaurants'] });
    if (!hadUnsavedForm) setForm(null);
  };
  const save = () => {
    if (!form) return;
    update.mutate({ id: restaurant.id, patch: form }, {
      onSuccess: () => { toast.success('সেটিংস সেভ হয়েছে'); setForm(null); qc.invalidateQueries({ queryKey: ['owner-restaurants'] }); },
      onError: (e: any) => toast.error(e.message),
    });
  };

  const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadRestaurantAsset(file, restaurant.id, 'logo');
      const { error } = await supabase.from('restaurants').update({ logo_url: url }).eq('id', restaurant.id);
      if (error) throw error;
      set('logo_url', url);
      qc.invalidateQueries({ queryKey: ['owner-restaurants'] });
      toast.success('লোগো আপলোড হয়েছে');
    } catch (err: any) { toast.error(err.message); }
    finally { setUploadingLogo(false); }
  };

  

  return (
    <div className="space-y-4">
      <PixelEventsWidget />
      <Card>

      <CardHeader>
        <CardTitle className="text-base">অনলাইন ডেলিভারি সেটিংস</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between p-3 bg-muted/40 rounded">
          <div>
            <Label className="text-base font-medium">অনলাইন অর্ডার চালু</Label>
            <p className="text-xs text-muted-foreground">বন্ধ থাকলে কাস্টমার অর্ডার দিতে পারবে না</p>
          </div>
          <Switch
            checked={!!r.online_enabled}
            onCheckedChange={(c) => saveInstant({ online_enabled: c }, c ? '✅ অনলাইন অর্ডার চালু' : '⏸️ অনলাইন অর্ডার বন্ধ')}
          />
        </div>

        {!r.online_enabled && (
          <div className="p-3 bg-yellow-50 border border-yellow-300 rounded text-xs text-yellow-900">
            ⚠️ অনলাইন অর্ডার এখন বন্ধ। উপরের toggle ON করে চালু করুন।
          </div>
        )}

        <div className="border rounded p-3 space-y-3">
          <p className="font-medium text-sm">🏪 রেস্টুরেন্ট তথ্য</p>
          <div className="flex items-center gap-3">
            {r.logo_url ? (
              <img src={r.logo_url} alt="logo" className="w-16 h-16 rounded object-cover border" loading="lazy" decoding="async"/>
            ) : (
              <div className="w-16 h-16 rounded bg-muted flex items-center justify-center"><ImageIcon className="h-6 w-6 text-muted-foreground" /></div>
            )}
            <div>
              <input ref={logoRef} type="file" accept="image/*" hidden onChange={uploadLogo} />
              <Button size="sm" variant="outline" onClick={() => logoRef.current?.click()} disabled={uploadingLogo}>
                <Upload className="h-4 w-4 mr-1" /> {uploadingLogo ? 'আপলোড...' : 'লোগো আপলোড'}
              </Button>
            </div>
          </div>
          <div><Label>নাম</Label><Input value={r.name ?? ''} onChange={(e) => set('name', e.target.value)} /></div>
          <div><Label>ঠিকানা</Label><Textarea rows={2} value={r.address ?? ''} onChange={(e) => set('address', e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>ফোন</Label><Input value={r.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></div>
            <div><Label>ডেলিভারি সময়</Label><Input placeholder="৩০-৪৫ মিনিট" value={r.online_delivery_time_text ?? ''} onChange={(e) => set('online_delivery_time_text', e.target.value)} /></div>
          </div>
        </div>


        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Latitude</Label>
            <Input type="number" step="0.000001" value={r.latitude ?? ''} onChange={(e) => set('latitude', e.target.value ? Number(e.target.value) : null)} />
          </div>
          <div>
            <Label>Longitude</Label>
            <Input type="number" step="0.000001" value={r.longitude ?? ''} onChange={(e) => set('longitude', e.target.value ? Number(e.target.value) : null)} />
          </div>
        </div>
        <Button variant="outline" size="sm" type="button" onClick={() => {
          navigator.geolocation.getCurrentPosition(
            (pos) => { set('latitude', pos.coords.latitude); set('longitude', pos.coords.longitude); toast.success('লোকেশন সেট হয়েছে'); },
            () => toast.error('লোকেশন পাওয়া যায়নি'),
          );
        }}>📍 বর্তমান লোকেশন ব্যবহার করুন</Button>

        {/* 💰 Dedicated delivery charge box — owner per-km override */}
        <div className="border-2 border-primary/40 bg-primary/5 rounded-lg p-4 space-y-3">
          <div>
            <p className="font-bold text-sm flex items-center gap-2">🛵 ডেলিভারি চার্জ</p>
            <p className="text-[11px] text-muted-foreground mt-1">
              প্রতি km এ কত টাকা নিবেন। ফাঁকা রাখলে admin এর চার্জ হবে।
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>ডেলিভারি ফি / km (৳)</Label>
              <Input
                type="number"
                min={0}
                step="1"
                value={r.online_delivery_fee_per_km ?? ''}
                placeholder="যেমন: 15"
                onChange={(e) => set('online_delivery_fee_per_km', e.target.value === '' ? null : Number(e.target.value))}
                onBlur={(e) => {
                  const v = e.target.value === '' ? null : Number(e.target.value);
                  if (v !== (restaurant?.online_delivery_fee_per_km ?? null)) {
                    saveInstant({ online_delivery_fee_per_km: v }, '✅ ডেলিভারি ফি সেভ হয়েছে');
                  }
                }}
              />
            </div>
            <div>
              <Label>সার্ভিস রেডিয়াস (km)</Label>
              <Input
                type="number"
                step="0.5"
                value={r.online_service_radius_km ?? 5}
                onChange={(e) => set('online_service_radius_km', Number(e.target.value))}
                onBlur={(e) => {
                  const v = Number(e.target.value);
                  if (v !== (restaurant?.online_service_radius_km ?? 5)) {
                    saveInstant({ online_service_radius_km: v }, '✅ রেডিয়াস সেভ হয়েছে');
                  }
                }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>সর্বনিম্ন অর্ডার (৳)</Label>
            <Input type="number" value={r.online_min_order_amount ?? 0} onChange={(e) => set('online_min_order_amount', Number(e.target.value))} />
            <div className="flex items-center justify-between mt-2 p-2 border rounded">
              <span className="text-xs">সর্বনিম্ন অর্ডার বাধ্যতামূলক</span>
              <Switch checked={!!r.online_min_order_enforced} onCheckedChange={(c) => saveInstant({ online_min_order_enforced: c }, c ? '✅ সর্বনিম্ন অর্ডার চালু' : '⏸️ সর্বনিম্ন অর্ডার বন্ধ')} />
            </div>
          </div>
          <div>
            <Label>প্ল্যাটফর্ম ফি %</Label>
            <Input type="number" step="0.5" value={r.online_platform_fee_percent ?? 5} onChange={(e) => set('online_platform_fee_percent', Number(e.target.value))} />
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-sm font-medium">🏷️ ক্যাটাগরি</Label>
          <p className="text-[11px] text-muted-foreground">যে ক্যাটাগরিতে আপনার দোকান দেখাতে চান</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'food', label: '🍔 Food' },
              { key: 'dessert', label: '🍰 Desserts' },
              { key: 'grocery', label: '🛒 Grocery' },
              { key: 'fruit', label: '🍎 Fruits' },
              { key: 'pharma', label: '💊 Pharmacy' },
              { key: 'tea', label: '☕ Tea Time' },
              { key: 'combo', label: '🍕 Combos' },
              { key: 'deal', label: '🎁 Deals' },
              { key: 'flower', label: '💐 Flowers' },
            ].map((c) => {
              const cats: string[] = Array.isArray(r.online_categories) ? r.online_categories : [];
              const checked = cats.includes(c.key);
              return (
                <label key={c.key} className={`flex items-center gap-2 p-2 border rounded cursor-pointer text-sm ${checked ? 'bg-primary/10 border-primary' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const next = e.target.checked ? [...cats, c.key] : cats.filter((x) => x !== c.key);
                      saveInstant({ online_categories: next });
                    }}
                  />
                  <span>{c.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-sm font-medium">পেমেন্ট মেথড</Label>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between p-2 border rounded">
              <span>📱 bKash (Manual TrxID)</span>
              <Switch checked={!!r.online_accept_bkash} onCheckedChange={(c) => saveInstant({ online_accept_bkash: c }, 'bKash সেটিংস সেভ হয়েছে')} />
            </div>
            <div className="flex items-center justify-between p-2 border rounded">
              <span>📱 Nagad (Manual TrxID)</span>
              <Switch checked={!!r.online_accept_nagad} onCheckedChange={(c) => saveInstant({ online_accept_nagad: c }, 'Nagad সেটিংস সেভ হয়েছে')} />
            </div>
            <div className="flex items-center justify-between p-2 border rounded">
              <span>💵 Cash on Delivery</span>
              <Switch checked={!!r.online_accept_cod} onCheckedChange={(c) => saveInstant({ online_accept_cod: c }, 'Cash on Delivery সেটিংস সেভ হয়েছে')} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>bKash নম্বর</Label>
              <Input value={r.bkash_number ?? ''} onChange={(e) => set('bkash_number', e.target.value)} />
            </div>
            <div>
              <Label>Nagad নম্বর</Label>
              <Input value={r.nagad_number ?? ''} onChange={(e) => set('nagad_number', e.target.value)} />
            </div>
          </div>
        </div>

        <Button onClick={save} disabled={!form || update.isPending} className="w-full">
          {update.isPending ? 'সেভ হচ্ছে...' : '💾 সেভ করুন'}
        </Button>
      </CardContent>
    </Card>
    </div>
  );

}

// ===================== Coupons Tab =====================
import { COUPON_TEMPLATES, type CouponTemplate } from '@/lib/couponTemplates';
import { Sparkles } from 'lucide-react';

function OwnerCouponsTab({ restaurantId }: { restaurantId?: string }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<any>({ title: '', code: '', discount_type: 'flat', discount_value: 0, min_order_amount: 0, max_discount_amount: null as number | null });
  const [coupons, setCoupons] = useState<any[]>([]);
  const [tplSearch, setTplSearch] = useState('');
  const [tplFilter, setTplFilter] = useState<'all' | CouponTemplate['tag']>('all');
  const [adminCoupons, setAdminCoupons] = useState<any[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const refresh = async () => {
    if (!restaurantId) return;
    const [own, admins, links] = await Promise.all([
      supabase.from('online_coupons').select('id, restaurant_id, created_by_admin, title, code, discount_type, discount_value, min_order_amount, max_discount_amount, usage_limit, used_count, starts_at, expires_at, is_active, created_at, updated_at, new_users_only, applicable_menu_item_ids, applicable_categories, stackable_with_cashback, description, per_user_limit').eq('restaurant_id', restaurantId).order('created_at', { ascending: false }),
      supabase.from('online_coupons').select('id, restaurant_id, created_by_admin, title, code, discount_type, discount_value, min_order_amount, max_discount_amount, usage_limit, used_count, starts_at, expires_at, is_active, created_at, updated_at, new_users_only, applicable_menu_item_ids, applicable_categories, stackable_with_cashback, description, per_user_limit').eq('created_by_admin', true).eq('is_active', true).order('created_at', { ascending: false }),
      supabase.from('restaurant_admin_coupons').select('coupon_id,enabled').eq('restaurant_id', restaurantId),
    ]);
    setCoupons(own.data || []);
    setAdminCoupons(admins.data || []);
    setSelected(new Set((links.data || []).filter((l: any) => l.enabled).map((l: any) => l.coupon_id)));
  };

  useEffect(() => { refresh(); /* eslint-disable-next-line */ }, [restaurantId]);

  const create = async () => {
    if (!restaurantId || !form.title) return toast.error('টাইটেল দিন');
    if (!form.discount_value || form.discount_value <= 0) return toast.error('ভ্যালু দিন');
    const { error } = await supabase.from('online_coupons').insert({
      restaurant_id: restaurantId,
      created_by_admin: false,
      title: form.title,
      code: form.code || null,
      discount_type: form.discount_type,
      discount_value: form.discount_value,
      min_order_amount: form.min_order_amount,
      max_discount_amount: form.max_discount_amount,
      is_active: true,
    });
    if (error) return toast.error(error.message);
    toast.success('কুপন তৈরি হয়েছে');
    setForm({ title: '', code: '', discount_type: 'flat', discount_value: 0, min_order_amount: 0, max_discount_amount: null });
    refresh();
  };

  const quickAdd = async (tpl: CouponTemplate) => {
    if (!restaurantId) return;
    const { error } = await supabase.from('online_coupons').insert({
      restaurant_id: restaurantId,
      created_by_admin: false,
      title: tpl.form.title,
      code: tpl.form.code,
      discount_type: tpl.form.discount_type,
      discount_value: tpl.form.discount_value,
      min_order_amount: tpl.form.min_order_amount,
      max_discount_amount: tpl.form.max_discount_amount ?? null,
      is_active: true,
    });
    if (error) return toast.error(error.message);
    toast.success(`✅ ${tpl.label} যোগ হয়েছে`);
    refresh();
  };
  const loadIntoForm = (tpl: CouponTemplate) => {
    setForm({ ...tpl.form, max_discount_amount: tpl.form.max_discount_amount ?? null });
    toast.success(`টেমপ্লেট লোড: ${tpl.label}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleActive = async (c: any) => {
    await supabase.from('online_coupons').update({ is_active: !c.is_active }).eq('id', c.id);
    refresh();
  };
  const del = async (c: any) => {
    if (!confirm('ডিলিট করবেন?')) return;
    await supabase.from('online_coupons').delete().eq('id', c.id);
    refresh();
  };
  const toggleAdmin = async (couponId: string, enabled: boolean) => {
    if (!restaurantId) return;
    if (enabled) {
      await supabase.from('restaurant_admin_coupons').upsert({ restaurant_id: restaurantId, coupon_id: couponId, enabled: true }, { onConflict: 'restaurant_id,coupon_id' });
    } else {
      await supabase.from('restaurant_admin_coupons').delete().eq('restaurant_id', restaurantId).eq('coupon_id', couponId);
    }
    refresh();
  };

  const filteredTpls = COUPON_TEMPLATES.filter((t) => {
    if (tplFilter !== 'all' && t.tag !== tplFilter) return false;
    if (tplSearch && !`${t.label} ${t.form.code}`.toLowerCase().includes(tplSearch.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">⚡ প্রি-বিল্ট টেমপ্লেট ({COUPON_TEMPLATES.length}+ রকম)</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Input placeholder="🔍 টেমপ্লেট খুঁজুন" value={tplSearch} onChange={(e) => setTplSearch(e.target.value)} />
          <div className="flex gap-2 flex-wrap">
            {(['all', 'flat', 'percent', 'event', 'persona', 'mega'] as const).map((f) => (
              <Button key={f} size="sm" variant={tplFilter === f ? 'default' : 'outline'} onClick={() => setTplFilter(f)}>
                {f === 'all' ? 'সব' : f === 'flat' ? '💸 ফ্ল্যাট' : f === 'percent' ? '🎯 পার্সেন্ট' : f === 'event' ? '🎉 ইভেন্ট' : f === 'persona' ? '👤 পারসোনা' : '⚡ মেগা'}
              </Button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{filteredTpls.length} টি দেখানো হচ্ছে</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[420px] overflow-y-auto pr-1">
            {filteredTpls.map((tpl, i) => (
              <div key={i} className="border rounded p-2 space-y-2 hover:border-primary transition-colors">
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{tpl.label}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {tpl.form.code} · {tpl.form.discount_type === 'percent' ? `${tpl.form.discount_value}%` : `৳${tpl.form.discount_value}`}
                    {tpl.form.min_order_amount ? ` · min ৳${tpl.form.min_order_amount}` : ''}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" className="flex-1 h-7 text-xs" onClick={() => quickAdd(tpl)}>
                    <Sparkles className="w-3 h-3 mr-1" /> Add
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => loadIntoForm(tpl)}>Edit</Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">➕ কাস্টম কুপন তৈরি</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>টাইটেল</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="যেমন: ৳50 ছাড়" /></div>
            <div><Label>কোড (optional)</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="SAVE50" /></div>
            <div>
              <Label>টাইপ</Label>
              <select className="w-full border rounded h-10 px-2 bg-background" value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value })}>
                <option value="flat">ফ্ল্যাট (৳)</option>
                <option value="percent">পার্সেন্ট (%)</option>
              </select>
            </div>
            <div><Label>ভ্যালু</Label><Input type="number" value={form.discount_value || ''} onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) })} /></div>
            <div><Label>সর্বনিম্ন অর্ডার (৳)</Label><Input type="number" value={form.min_order_amount || ''} onChange={(e) => setForm({ ...form, min_order_amount: Number(e.target.value) })} /></div>
            <div><Label>সর্বোচ্চ ছাড় (৳)</Label><Input type="number" value={form.max_discount_amount ?? ''} onChange={(e) => setForm({ ...form, max_discount_amount: e.target.value ? Number(e.target.value) : null })} placeholder="পার্সেন্টে cap" /></div>
          </div>
          <Button onClick={create} className="w-full">তৈরি করুন</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">🎟️ আমার কুপন ({coupons.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {coupons.length === 0 && <p className="text-sm text-muted-foreground">এখনো কুপন নেই</p>}
          {coupons.map((c) => (
            <div key={c.id} className="flex items-center justify-between p-3 border rounded">
              <div>
                <p className="font-bold text-sm">{c.title} {c.code && <span className="text-xs text-muted-foreground">({c.code})</span>}</p>
                <p className="text-xs text-muted-foreground">
                  {c.discount_type === 'percent' ? `${c.discount_value}%` : `৳${c.discount_value}`} ছাড় · মিন ৳{c.min_order_amount}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={c.is_active} onCheckedChange={() => toggleActive(c)} />
                <Button size="sm" variant="ghost" onClick={() => del(c)}><Trash2 className="w-4 h-4" /></Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">⭐ অ্যাডমিন কুপন (সিলেক্ট করুন)</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {adminCoupons.length === 0 && <p className="text-sm text-muted-foreground">এখনো অ্যাডমিন কুপন নেই</p>}
          {adminCoupons.map((c) => (
            <div key={c.id} className="flex items-center justify-between p-3 border rounded">
              <div>
                <p className="font-bold text-sm">{c.title} {c.code && <span className="text-xs text-muted-foreground">({c.code})</span>}</p>
                <p className="text-xs text-muted-foreground">
                  {c.discount_type === 'percent' ? `${c.discount_value}%` : `৳${c.discount_value}`} ছাড় · মিন ৳{c.min_order_amount}
                </p>
              </div>
              <Switch checked={selected.has(c.id)} onCheckedChange={(v) => toggleAdmin(c.id, v)} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function OrderChatButton({ order }: { order: any }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="px-2" title="চ্যাট">
          <MessageCircle className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">💬 {order.order_code} — {order.customer_name}</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="customer">
          <TabsList className="grid grid-cols-2 w-full">
            <TabsTrigger value="customer">👤 কাস্টমার</TabsTrigger>
            <TabsTrigger value="rider" disabled={!order.rider_id}>🛵 রাইডার {order.rider_id ? '' : '(নেই)'}</TabsTrigger>
          </TabsList>
          <TabsContent value="customer" className="mt-3">
            <OrderChat
              onlineOrderId={order.id}
              restaurantId={order.restaurant_id}
              role="owner"
              counterpart="customer"
              senderName="রেস্তোরাঁ"
              height={320}
            />
          </TabsContent>
          <TabsContent value="rider" className="mt-3">
            {order.rider_id && (
              <OrderChat
                onlineOrderId={order.id}
                restaurantId={order.restaurant_id}
                role="owner"
                counterpart="rider"
                senderName="রেস্তোরাঁ"
                height={320}
              />
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
