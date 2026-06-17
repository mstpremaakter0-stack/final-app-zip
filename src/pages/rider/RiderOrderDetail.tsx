import { useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useRiderCtx } from './RiderLayout';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { ArrowLeft, MapPin, Phone, Navigation, AlertTriangle, Camera, Bike, Store, X } from 'lucide-react';
import RiderTrackingMap from '@/components/customer/RiderTrackingMap';
import IssueReportDialog from '@/components/rider/IssueReportDialog';
import SOSButton from '@/components/rider/SOSButton';
import OrderChat from '@/components/shared/OrderChat';
import RiderInboxButton from '@/components/rider/RiderInboxButton';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

export default function RiderOrderDetail() {
  const { orderId } = useParams();
  const nav = useNavigate();
  const { rider, refreshRider } = useRiderCtx();
  const qc = useQueryClient();
  const [codOpen, setCodOpen] = useState(false);
  const [codAmount, setCodAmount] = useState('');
  const [tipAmount, setTipAmount] = useState('');
  const [otpOpen, setOtpOpen] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [issueOpen, setIssueOpen] = useState(false);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: order } = useQuery({
    queryKey: ['rider-order', orderId],
    enabled: !!orderId,
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data } = await supabase
        .from('online_orders')
        .select('id, order_code, status, customer_name, customer_phone, customer_address, customer_lat, customer_lng, total, payment_method, distance_km, rider_lat, rider_lng, delivered_at, cancelled_at, proof_image_url, cod_collected, restaurant_id, created_at, restaurants(name, address, latitude, longitude)')
        .eq('id', orderId!)
        .maybeSingle();
      return data;
    },
  });

  if (!order) return <div className="p-4 text-zinc-400">লোড হচ্ছে...</div>;

  const rest: any = order.restaurants;

  const originParam = rider.current_lat && rider.current_lng
    ? `&origin=${rider.current_lat},${rider.current_lng}`
    : '';

  const customerMapsHref = order.customer_lat && order.customer_lng
    ? `https://www.google.com/maps/dir/?api=1&destination=${order.customer_lat},${order.customer_lng}${originParam}&travelmode=driving`
    : order.customer_address
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(order.customer_address)}${originParam}&travelmode=driving`
      : `https://www.google.com/maps`;

  const restaurantMapsHref = rest?.latitude && rest?.longitude
    ? `https://www.google.com/maps/dir/?api=1&destination=${rest.latitude},${rest.longitude}${originParam}&travelmode=driving`
    : rest?.address || rest?.name
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(rest?.address || rest?.name || '')}${originParam}&travelmode=driving`
      : `https://www.google.com/maps`;

  const updateStatus = async (status: 'picked_up' | 'on_the_way', tsCol: 'picked_up_at' | 'on_the_way_at') => {
    const payload: any = { status, [tsCol]: new Date().toISOString() };
    const { error } = await (supabase as any).from('online_orders').update(payload).eq('id', order.id);
    if (error) return toast.error(error.message);
    toast.success(status === 'picked_up' ? '✅ Pickup confirmed' : '🛵 পথে আছেন');
    qc.invalidateQueries({ queryKey: ['rider-order', orderId] });
    qc.invalidateQueries({ queryKey: ['rider-active', rider.id] });
  };

  const openDeliver = () => {
    setOtpInput('');
    setOtpOpen(true);
  };

  const verifyOtpAndProceed = () => {
    if (order.delivery_otp && otpInput.trim() !== String(order.delivery_otp).trim()) {
      return toast.error('❌ ভুল OTP — কাস্টমারের কাছ থেকে সঠিক ৪-ডিজিট কোড নিন');
    }
    setOtpOpen(false);
    if (order.payment_method === 'cod') {
      setCodAmount(String(Number(order.total).toFixed(0)));
      setCodOpen(true);
    } else {
      confirmDeliver(0);
    }
  };

  const uploadProof = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) return toast.error('সর্বোচ্চ 5MB');
    setUploading(true);
    const path = `${rider.id}/${order.id}-${Date.now()}.${file.name.split('.').pop()}`;
    const { error } = await supabase.storage.from('delivery-proofs').upload(path, file, { upsert: true });
    if (error) { setUploading(false); return toast.error(error.message); }
    const { data: { publicUrl } } = supabase.storage.from('delivery-proofs').getPublicUrl(path);
    setProofUrl(publicUrl);
    setUploading(false);
    toast.success('📸 ছবি আপলোড হয়েছে');
  };

  const confirmDeliver = async (codCollected: number) => {
    const base = Number(rider.commission_per_order);
    const tip = Number(tipAmount) || 0;
    const earning = base + tip;

    // Get rider's current GPS for fraud check
    const getPos = () => new Promise<{ lat: number | null; lng: number | null }>((resolve) => {
      if (!navigator.geolocation) return resolve({ lat: null, lng: null });
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => resolve({ lat: rider.current_lat, lng: rider.current_lng }),
        { enableHighAccuracy: true, timeout: 4000 }
      );
    });
    const { lat, lng } = await getPos();

    const { data, error } = await (supabase as any).rpc('rider_secure_deliver', {
      p_order_id: order.id,
      p_otp: otpInput || order.delivery_otp || '',
      p_lat: lat, p_lng: lng,
      p_proof_url: proofUrl || null,
      p_cod_collected: codCollected,
      p_tip: tip,
    });
    if (error) return toast.error(error.message);
    const res: any = data;
    if (!res?.ok) {
      return toast.error(res?.message || `Delivery ব্যর্থ: ${res?.reason || 'unknown'}`);
    }

    if (codCollected > 0 || tip > 0) {
      await supabase.from('rider_cod_ledger').insert({
        rider_id: rider.id, online_order_id: order.id,
        amount: codCollected, earning, base_payout: base, tip_amount: tip,
      } as any);
    }
    await supabase.from('riders').update({
      total_deliveries: rider.total_deliveries + 1,
      total_cod_collected: Number(rider.total_cod_collected) + codCollected,
      total_earnings: Number(rider.total_earnings) + earning,
      last_delivered_at: new Date().toISOString(),
    }).eq('id', rider.id);
    try { await (supabase as any).rpc('bump_rider_streak', { _rider_id: rider.id }); } catch {}

    setCodOpen(false);
    const flagNote = res.flags?.length > 0 ? ` ⚠️ ${res.flags.length} flag` : '';
    toast.success(`🎉 Delivered! Score ${res.score_delta > 0 ? '+' : ''}${res.score_delta}${flagNote}`);
    await refreshRider();
    nav('/rider');
  };

  return (
    <div className="bg-black text-white min-h-full">
      <div className="sticky top-0 z-20 bg-zinc-900 border-b border-zinc-800 p-3 flex items-center gap-2">
        <button onClick={() => nav('/rider')}><ArrowLeft className="w-5 h-5" /></button>
        <div className="flex-1">
          <div className="font-bold">{order.order_code}</div>
          <div className="text-xs text-zinc-400 capitalize">{String(order.status).replace('_', ' ')}</div>
        </div>
        <Badge variant={order.payment_method === 'cod' ? 'destructive' : 'default'}>
          {order.payment_method === 'cod' ? 'COD' : 'Paid'} ৳{Number(order.total).toFixed(0)}
        </Badge>
      </div>

      <div className="p-3 space-y-3">
        {/* Status progress */}
        <div className="flex items-center gap-1 text-[10px] font-semibold">
          {(['ready','picked_up','on_the_way','delivered'] as const).map((s, i) => {
            const cur = ['ready','picked_up','on_the_way','delivered'].indexOf(order.status as string);
            const active = i <= cur;
            return (
              <div key={s} className={`flex-1 h-1.5 rounded-full ${active ? 'bg-pink-500' : 'bg-zinc-700'}`} />
            );
          })}
        </div>

        <RiderTrackingMap
          restaurantId={order.restaurant_id}
          customerLat={order.customer_lat ? Number(order.customer_lat) : null}
          customerLng={order.customer_lng ? Number(order.customer_lng) : null}
          riderLat={rider.current_lat}
          riderLng={rider.current_lng}
          height={240}
        />

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              window.open(restaurantMapsHref, '_blank', 'noopener,noreferrer');
            }}
            className="inline-flex items-center justify-center h-10 px-4 rounded-md text-sm font-medium border border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 transition-colors"
          >
            <Store className="w-4 h-4 mr-1.5" /> রেস্তোরাঁ
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              window.open(customerMapsHref, '_blank', 'noopener,noreferrer');
            }}
            className="inline-flex items-center justify-center h-10 px-4 rounded-md text-sm font-medium bg-pink-600 hover:bg-pink-700 text-white transition-colors"
          >
            <Navigation className="w-4 h-4 mr-1.5" /> কাস্টমার
          </button>
        </div>

        {/* Inbox button (chat with restaurant + customer) — right below map buttons */}
        {order.restaurant_id && (
          <RiderInboxButton
            onlineOrderId={order.id}
            restaurantId={order.restaurant_id}
            senderName={rider.name || 'Rider'}
          />
        )}

        <Card className="bg-zinc-900 border-zinc-800 text-white">
          <CardContent className="p-3 space-y-2">
            <div className="text-xs text-zinc-400">🏪 রেস্তোরাঁ</div>
            <div className="font-semibold text-sm">{rest?.name}</div>
            <div className="text-xs text-zinc-400">{rest?.address}</div>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900 border-zinc-800 text-white">
          <CardContent className="p-3 space-y-2">
            <div className="text-xs text-zinc-400">🏠 কাস্টমার</div>
            <div className="font-semibold text-sm">{order.customer_name}</div>
            <div className="text-xs text-zinc-400 flex items-center gap-1"><MapPin className="w-3 h-3" />{order.customer_address}</div>
            <a href={`tel:${order.customer_phone}`} className="text-pink-400 text-sm flex items-center gap-1 font-semibold">
              <Phone className="w-4 h-4" />{order.customer_phone}
            </a>
          </CardContent>
        </Card>

        <Card className="bg-zinc-900 border-zinc-800 text-white">
          <CardContent className="p-3 space-y-1 text-sm">
            <div className="font-semibold mb-2">📋 Items</div>
            {(order.items as any[])?.map((it: any, i: number) => (
              <div key={i} className="flex justify-between text-xs">
                <span>{it.qty || it.quantity}× {it.name}</span>
                <span>৳{Number(it.price * (it.qty || it.quantity || 1)).toFixed(0)}</span>
              </div>
            ))}
            <div className="border-t border-zinc-800 pt-2 mt-2 flex justify-between font-bold">
              <span>মোট</span><span>৳{Number(order.total).toFixed(0)}</span>
            </div>
          </CardContent>
        </Card>





        {/* Status action buttons */}
        {['confirmed','preparing','accepted','assigned'].includes(String(order.status)) && (
          <Button onClick={() => updateStatus('picked_up', 'picked_up_at')} className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold" size="lg">
            🏪 রেস্তোরাঁ থেকে Pickup করেছি
          </Button>
        )}

        {order.status === 'ready' && (
          <Button onClick={() => updateStatus('picked_up', 'picked_up_at')} className="w-full bg-amber-500 hover:bg-amber-600 text-black font-bold" size="lg">
            🍽️ Pickup করেছি
          </Button>
        )}

        {order.status === 'picked_up' && (
          <Button onClick={() => updateStatus('on_the_way', 'on_the_way_at')} className="w-full bg-blue-600 hover:bg-blue-700" size="lg">
            <Bike className="w-5 h-5 mr-2" /> যাত্রা শুরু (On the way)
          </Button>
        )}

        {order.status === 'on_the_way' && (
          <>
            {/* Delivery proof upload (optional) */}
            <Card className="bg-zinc-900 border-zinc-800 text-white">
              <CardContent className="p-3 space-y-2">
                <div className="text-xs text-zinc-400 flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5" /> ডেলিভারি Proof (Optional)
                </div>
                {proofUrl ? (
                  <div className="relative">
                    <img src={proofUrl} alt="proof" className="w-full h-40 object-cover rounded-lg" />
                    <button onClick={() => setProofUrl(null)} className="absolute top-1 right-1 bg-black/70 rounded-full p-1">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="w-full border-zinc-700 bg-zinc-800 hover:bg-zinc-700"
                  >
                    <Camera className="w-4 h-4 mr-2" /> {uploading ? 'আপলোড হচ্ছে...' : 'ছবি তুলুন / আপলোড করুন'}
                  </Button>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && uploadProof(e.target.files[0])}
                />
              </CardContent>
            </Card>

            <Button onClick={openDeliver} className="w-full bg-green-600 hover:bg-green-700" size="lg">
              ✅ Delivered{order.payment_method === 'cod' ? ' + COD নিয়েছি' : ''}
            </Button>
          </>
        )}

        <Button
          onClick={() => setIssueOpen(true)}
          variant="outline"
          className="w-full border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20"
        >
          <AlertTriangle className="w-4 h-4 mr-2" /> সমস্যা রিপোর্ট করুন
        </Button>
      </div>

      <SOSButton riderId={rider.id} orderId={order.id} />

      <IssueReportDialog
        riderId={rider.id}
        orderId={order.id}
        open={issueOpen}
        onOpenChange={setIssueOpen}
      />

      <Dialog open={codOpen} onOpenChange={setCodOpen}>
        <DialogContent className="bg-zinc-900 text-white border-zinc-800">
          <DialogHeader><DialogTitle>💵 Delivery Confirm</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-zinc-400 mb-1 block">COD Amount (কাস্টমার দিয়েছে)</label>
              <Input type="number" value={codAmount} onChange={(e) => setCodAmount(e.target.value)} className="bg-zinc-800 border-zinc-700" placeholder="0" />
            </div>
            <div>
              <label className="text-xs text-emerald-400 mb-1 block">💝 Tip (যদি দিয়ে থাকে)</label>
              <Input type="number" value={tipAmount} onChange={(e) => setTipAmount(e.target.value)} className="bg-zinc-800 border-emerald-700/50" placeholder="0" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCodOpen(false)} className="border-zinc-700">Cancel</Button>
            <Button onClick={() => confirmDeliver(Number(codAmount) || 0)} className="bg-green-600">Confirm</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={otpOpen} onOpenChange={setOtpOpen}>
        <DialogContent className="bg-zinc-900 text-white border-zinc-800">
          <DialogHeader><DialogTitle>🔐 Delivery OTP যাচাই</DialogTitle></DialogHeader>
          <p className="text-xs text-zinc-400">কাস্টমারকে তার অর্ডারের ৪-ডিজিট OTP জিজ্ঞেস করুন এবং এখানে লিখুন।</p>
          <Input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={otpInput}
            onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="০০০০"
            className="bg-zinc-800 border-zinc-700 text-center text-2xl font-bold tracking-[0.5em]"
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOtpOpen(false)} className="border-zinc-700">Cancel</Button>
            <Button onClick={verifyOtpAndProceed} disabled={otpInput.length !== 4} className="bg-green-600">যাচাই করুন</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
