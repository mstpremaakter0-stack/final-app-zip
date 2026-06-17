import { useEffect, useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { MapPin, Package, Phone, Clock, Navigation } from 'lucide-react';

interface Props {
  request: any | null;
  rider: any;
  onAccept: (reqId: string, orderId: string) => any;
  onReject: (reqId: string) => any;
}

const haversineKm = (a: [number, number], b: [number, number]) => {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const la1 = (a[0] * Math.PI) / 180;
  const la2 = (b[0] * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

const gmapsTo = (lat?: number, lng?: number, addr?: string) =>
  lat && lng
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`
    : addr
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addr)}&travelmode=driving`
      : 'https://www.google.com/maps';


export default function IncomingRequestModal({ request, rider, onAccept, onReject }: Props) {
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!request) return;
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(request.expires_at).getTime() - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [request]);

  if (!request) return null;
  const o = request.online_orders;
  const rest = o?.restaurants;
  const distR2Rest = (rider?.current_lat && rest?.latitude)
    ? haversineKm([rider.current_lat, rider.current_lng], [Number(rest.latitude), Number(rest.longitude)])
    : null;
  const distRest2Cust = (rest?.latitude && o?.customer_lat)
    ? haversineKm([Number(rest.latitude), Number(rest.longitude)], [Number(o.customer_lat), Number(o.customer_lng)])
    : null;
  const totalKm = (distR2Rest != null && distRest2Cust != null) ? distR2Rest + distRest2Cust : null;
  const isCod = o?.payment_method === 'cod';
  const danger = left <= 10;

  const handleAccept = async () => {
    setBusy(true);
    try { await onAccept(request.id, o.id); } finally { setBusy(false); }
  };
  const handleReject = async () => {
    setBusy(true);
    try { await onReject(request.id); } finally { setBusy(false); }
  };

  return (
    <Dialog open={!!request && left > 0}>
      <DialogContent
        className="max-w-md p-0 overflow-hidden border-0 sm:rounded-3xl gap-0 [&>button]:hidden"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {/* Header with countdown */}
        <div className={`px-5 py-4 ${danger ? 'bg-red-600' : 'bg-[#D6246E]'} text-white`}>
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] uppercase tracking-wider opacity-90">🚨 নতুন Order Request</div>
              <div className="font-bold text-lg">#{o?.order_code}</div>
            </div>
            <div className={`flex items-center gap-1.5 text-xl font-bold ${danger ? 'animate-pulse' : ''}`}>
              <Clock className="w-5 h-5" />{left}s
            </div>
          </div>
        </div>

        <div className="p-4 space-y-3 bg-white max-h-[60vh] overflow-y-auto">
          <div className="flex items-center justify-between">
            <div className={`px-3 py-1.5 rounded-full text-xs font-bold ${isCod ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
              {isCod ? 'COD ' : 'Paid '}৳{Number(o?.total || 0).toFixed(0)}
            </div>
            {totalKm != null && (
              <div className="text-xs font-bold text-[#D6246E] bg-rose-50 px-3 py-1.5 rounded-full">
                মোট {totalKm.toFixed(1)} km
              </div>
            )}
          </div>

          {rest && (
            <div className="bg-rose-50/60 rounded-xl p-3">
              <div className="flex items-start gap-2">
                <Package className="w-4 h-4 text-[#D6246E] mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] text-zinc-500 uppercase">Pickup · Restaurant</div>
                  <div className="text-sm font-bold truncate">{rest.name}</div>
                  <div className="text-[11px] text-zinc-600 truncate">{rest.address}</div>
                </div>
                {distR2Rest != null && <div className="text-[10px] font-bold shrink-0">~{distR2Rest.toFixed(1)} km</div>}
              </div>
              <div className="flex gap-1.5 mt-2">
                {rest.phone && (
                  <a href={`tel:${rest.phone}`} className="flex-1 text-center text-[11px] font-semibold bg-white border border-rose-200 rounded-lg py-1.5 flex items-center justify-center gap-1">
                    <Phone className="w-3 h-3" /> Call
                  </a>
                )}
                <a href={gmapsTo(rest.latitude, rest.longitude, rest.address)} target="_blank" rel="noreferrer"
                  className="flex-1 text-center text-[11px] font-semibold bg-white border border-rose-200 rounded-lg py-1.5 flex items-center justify-center gap-1">
                  <Navigation className="w-3 h-3" /> Maps
                </a>
              </div>
            </div>
          )}

          <div className="bg-zinc-50 rounded-xl p-3">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#D6246E] mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] text-zinc-500 uppercase">Drop · Customer</div>
                <div className="text-sm font-bold truncate">{o?.customer_name}</div>
                <div className="text-[11px] text-zinc-600 truncate">{o?.customer_address}</div>
              </div>
              {distRest2Cust != null && <div className="text-[10px] font-bold shrink-0">~{distRest2Cust.toFixed(1)} km</div>}
            </div>
            <div className="flex gap-1.5 mt-2">
              {o?.customer_phone && (
                <a href={`tel:${o.customer_phone}`} className="flex-1 text-center text-[11px] font-semibold bg-white border border-zinc-200 rounded-lg py-1.5 flex items-center justify-center gap-1">
                  <Phone className="w-3 h-3" /> Call
                </a>
              )}
              <a href={gmapsTo(o?.customer_lat, o?.customer_lng, o?.customer_address)} target="_blank" rel="noreferrer"
                className="flex-1 text-center text-[11px] font-semibold bg-white border border-zinc-200 rounded-lg py-1.5 flex items-center justify-center gap-1">
                <Navigation className="w-3 h-3" /> Maps
              </a>
            </div>
          </div>
        </div>

        {/* Big action buttons */}
        <div className="grid grid-cols-2 gap-0 border-t">
          <Button onClick={handleReject} disabled={busy} variant="ghost"
            className="rounded-none h-16 text-base font-bold text-zinc-600 hover:bg-zinc-100">
            ❌ Reject
          </Button>
          <Button onClick={handleAccept} disabled={busy}
            className="rounded-none h-16 text-base font-bold bg-[#D6246E] hover:bg-[#a01854] text-white">
            ✅ Accept
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
