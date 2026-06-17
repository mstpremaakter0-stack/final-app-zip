import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { AlertOctagon, X, Phone, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';

export default function SOSButton({ riderId, orderId }: { riderId: string; orderId?: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  const send = async () => {
    setSending(true);
    let lat: number | null = null, lng: number | null = null;
    try {
      const pos = await new Promise<GeolocationPosition>((res, rej) =>
        navigator.geolocation.getCurrentPosition(res, rej, { timeout: 5000 })
      );
      lat = pos.coords.latitude;
      lng = pos.coords.longitude;
    } catch {}

    const { error } = await supabase.from('rider_sos_alerts').insert({
      rider_id: riderId,
      order_id: orderId || null,
      lat, lng,
      note: note.trim() || null,
    });
    setSending(false);
    if (error) return toast.error(error.message);
    toast.success('🚨 SOS পাঠানো হয়েছে — admin আপনার সাথে যোগাযোগ করবে');
    setNote('');
    setOpen(false);
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="SOS Emergency"
        className="fixed bottom-24 right-4 z-40 w-14 h-14 rounded-full bg-red-600 text-white shadow-xl shadow-red-300 flex items-center justify-center hover:bg-red-700 active:scale-95 transition-all ring-4 ring-red-200 animate-pulse"
      >
        <AlertOctagon className="w-7 h-7" />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-red-700 flex items-center gap-2">
              <AlertOctagon className="w-5 h-5" /> জরুরি সাহায্য
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-zinc-600">
              SOS পাঠালে আপনার current location সহ admin এর কাছে alert যাবে।
            </p>
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-red-700 font-semibold">
                <Phone className="w-3.5 h-3.5" /> জরুরি hotline: 999
              </div>
              <div className="flex items-center gap-2 text-zinc-600">
                <MapPin className="w-3.5 h-3.5" /> আপনার location auto-detect হবে
              </div>
            </div>
            <Textarea
              placeholder="কী হয়েছে সংক্ষেপে লিখুন (optional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={300}
            />
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setOpen(false)} className="flex-1">
                <X className="w-4 h-4 mr-1" /> বাতিল
              </Button>
              <Button onClick={send} disabled={sending} className="flex-1 bg-red-600 hover:bg-red-700">
                {sending ? 'পাঠাচ্ছি...' : '🚨 SOS পাঠান'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
