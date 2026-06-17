import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { QrCode, ScanLine, Check, X, RefreshCw } from 'lucide-react';

interface Props { restaurantId?: string }

export default function PickupVerifyDialog({ restaurantId }: Props) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [order, setOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const reset = () => { setCode(''); setOrder(null); };

  const lookup = async (raw: string) => {
    if (!restaurantId) return;
    let pcode = raw.trim().toUpperCase();
    // QR payload format: PICKUP:<order_code>:<pickup_code>
    if (pcode.startsWith('PICKUP:')) {
      const parts = pcode.split(':');
      pcode = parts[2] || '';
    }
    // Strip dashes / spaces from typed format like XXXX-XXXXXX
    pcode = pcode.replace(/[^A-Z0-9]/g, '');
    if (pcode.length < 4) { toast.error('কোড ছোট'); return; }
    setLoading(true);
    const { data, error } = await (supabase as any)
      .from('online_orders_full')
      .select('id, restaurant_id, order_code, customer_name, customer_phone, customer_address, customer_lat, customer_lng, items, subtotal, distance_km, delivery_fee, platform_fee, total, payment_method, payment_trx_id, payment_received, status, notes, rider_id, rider_assigned_at, picked_up_at, delivered_at, created_at, updated_at, source, entry_user_id, delivery_charge, fulfillment_type, scheduled_for, group_code, pickup_code, pickup_verified_at, rider_lat, rider_lng, rider_location_updated_at, rider_eta_minutes, rider_payout, assignment_attempts, rider_phone, cancelled_by, cancelled_at, refund_status, delivery_otp, delivery_otp_expires_at, on_the_way_at, delivery_proof_url, service_type, service_details, was_late, user_id, customer_eta_notified_stage, batch_id, batch_sequence, surge_multiplier_applied, fraud_flags, expected_eta_minutes, actual_delivery_minutes, delivered_lat, delivered_lng, client_uuid')
      .eq('restaurant_id', restaurantId)
      .eq('pickup_code', pcode)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    setLoading(false);
    if (error) { toast.error(error.message); return; }
    if (!data) { toast.error('❌ এই কোডের অর্ডার পাওয়া যায়নি'); setOrder(null); return; }
    setOrder(data);
    toast.success('✅ অর্ডার পাওয়া গেছে');
  };

  const markVerified = async () => {
    if (!order) return;
    const { error } = await supabase
      .from('online_orders')
      .update({ pickup_verified_at: new Date().toISOString(), status: 'delivered', delivered_at: new Date().toISOString() } as never)
      .eq('id', order.id);
    if (error) return toast.error(error.message);
    toast.success('✅ পিকআপ সম্পন্ন');
    reset();
    setOpen(false);
  };

  const startScan = async () => {
    setScanning(true);
    try {
      const id = 'pickup-qr-reader';
      const inst = new Html5Qrcode(id);
      scannerRef.current = inst;
      await inst.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        async (decoded) => {
          await stopScan();
          setCode(decoded);
          lookup(decoded);
        },
        () => {},
      );
    } catch (e: any) {
      toast.error(e?.message || 'ক্যামেরা চালু করা যায়নি');
      setScanning(false);
    }
  };

  const stopScan = async () => {
    try { await scannerRef.current?.stop(); scannerRef.current?.clear(); } catch { /* ignore */ }
    scannerRef.current = null;
    setScanning(false);
  };

  useEffect(() => { if (!open) { stopScan(); reset(); } /* eslint-disable-next-line */ }, [open]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline"><QrCode className="h-4 w-4 mr-1" /> পিকআপ ভেরিফাই</Button>
      </DialogTrigger>
      <DialogContent className="max-w-md max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle>🛍️ পিকআপ কোড ভেরিফাই</DialogTitle></DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="text-xs">১০-ডিজিট পিকআপ কোড</Label>
            <div className="flex gap-2 mt-1">
              <Input
                value={code}
                onChange={(e) => {
                  // Auto-format: insert dash after 4th char, strip non-alphanumerics
                  const raw = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                  const formatted = raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4, 10)}` : raw;
                  setCode(formatted);
                }}
                placeholder="XXXX-XXXXXX"
                className="font-mono tracking-widest text-center text-lg h-11"
                maxLength={11}
                inputMode="text"
                autoCapitalize="characters"
              />
              <Button onClick={() => lookup(code)} disabled={loading || !code} className="h-11">
                {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : 'খুঁজুন'}
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="h-px bg-border flex-1" />
            <span className="text-xs text-muted-foreground">অথবা</span>
            <div className="h-px bg-border flex-1" />
          </div>

          {!scanning ? (
            <Button onClick={startScan} variant="outline" className="w-full h-11">
              <ScanLine className="h-4 w-4 mr-1" /> QR ক্যামেরায় স্ক্যান করুন
            </Button>
          ) : (
            <div className="space-y-2">
              <div id="pickup-qr-reader" className="rounded-lg overflow-hidden border-2 border-primary" />
              <Button onClick={stopScan} variant="outline" className="w-full">স্ক্যান বন্ধ</Button>
            </div>
          )}

          {order && (() => {
            const pcode: string = order.pickup_code || '';
            const formatted = pcode.length >= 8 ? `${pcode.slice(0, 4)}-${pcode.slice(4)}` : pcode;
            const verified = !!order.pickup_verified_at;
            return (
              <div className={`border-2 rounded-lg p-3 space-y-2 ${verified ? 'border-green-500 bg-green-50' : 'border-primary bg-primary/5 animate-in fade-in zoom-in-95'}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-bold">{order.order_code}</p>
                    <p className="text-xs text-muted-foreground">{new Date(order.created_at).toLocaleString('bn-BD')}</p>
                  </div>
                  <Badge>{order.status}</Badge>
                </div>
                <p className="text-sm"><strong>{order.customer_name}</strong> — {order.customer_phone}</p>
                <div className="bg-background rounded p-2 space-y-0.5 text-sm">
                  {(order.items as any[]).map((it, i) => (
                    <div key={i} className="flex justify-between"><span>{it.name} × {it.qty}</span><span>৳{it.line_total}</span></div>
                  ))}
                  <div className="border-t pt-1 mt-1 flex justify-between font-bold"><span>মোট</span><span>৳{order.total}</span></div>
                </div>
                <p className="text-xs">পেমেন্ট: <b>{String(order.payment_method).toUpperCase()}</b> {order.payment_trx_id ? `(${order.payment_trx_id})` : ''}</p>
                <p className="text-center text-2xl font-black tracking-[0.2em] font-mono text-primary break-all">{formatted}</p>

                {verified ? (
                  <div className="text-center text-sm text-green-700 font-bold bg-green-100 rounded p-2 border border-green-300">
                    ⚠️ এই কোড ইতিমধ্যে ভেরিফাই হয়েছে ({new Date(order.pickup_verified_at).toLocaleString('bn-BD')})
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button onClick={markVerified} className="flex-1 h-11"><Check className="h-4 w-4 mr-1" /> পিকআপ কনফার্ম</Button>
                    <Button onClick={reset} variant="outline" className="h-11"><X className="h-4 w-4" /></Button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </DialogContent>
    </Dialog>
  );
}
