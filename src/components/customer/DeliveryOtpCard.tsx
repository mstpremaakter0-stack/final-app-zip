import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Copy, RefreshCcw, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

interface Props {
  orderCode: string;
  otp: string;
  expiresAt: string | null;
  onRefreshed: () => void;
}

function fmt(secs: number) {
  if (secs <= 0) return '00:00';
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function DeliveryOtpCard({ orderCode, otp, expiresAt, onRefreshed }: Props) {
  const expMs = expiresAt ? new Date(expiresAt).getTime() : 0;
  const [left, setLeft] = useState(Math.max(0, Math.floor((expMs - Date.now()) / 1000)));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLeft(Math.max(0, Math.floor((expMs - Date.now()) / 1000)));
    const t = setInterval(() => setLeft(Math.max(0, Math.floor((expMs - Date.now()) / 1000))), 1000);
    return () => clearInterval(t);
  }, [expMs]);

  const expired = expiresAt && left <= 0;
  const danger = !expired && left > 0 && left <= 300; // <5 min

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(otp);
      toast.success('OTP কপি হয়েছে');
    } catch {
      toast.error('কপি করা যায়নি');
    }
  };

  const resend = async () => {
    setBusy(true);
    const { error } = await supabase.rpc('regenerate_delivery_otp', { p_order_code: orderCode });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('নতুন OTP তৈরি হয়েছে');
    onRefreshed();
  };

  return (
    <Card className={`border-2 ${expired ? 'border-zinc-300 bg-zinc-50' : 'border-amber-400 bg-amber-50'}`}>
      <CardContent className="p-4 text-center space-y-3">
        <p className={`text-xs font-bold ${expired ? 'text-zinc-500' : 'text-amber-700'}`}>
          ডেলিভারি OTP — রাইডারকে দেখান
        </p>

        <p className={`text-4xl font-black tracking-[0.4em] font-mono ${expired ? 'text-zinc-400 line-through' : 'text-amber-700'}`}>
          {otp}
        </p>

        {expiresAt && (
          <div className={`flex items-center justify-center gap-1.5 text-xs font-semibold ${expired ? 'text-red-600' : danger ? 'text-red-600' : 'text-amber-700/80'}`}>
            <Clock className="w-3.5 h-3.5" />
            {expired ? 'OTP মেয়াদ শেষ — নতুন OTP নিন' : `মেয়াদ: ${fmt(left)}`}
          </div>
        )}

        <div className="flex gap-2 justify-center pt-1">
          <Button
            size="sm"
            variant="outline"
            onClick={copy}
            disabled={!!expired}
            className="border-amber-300 text-amber-800 hover:bg-amber-100"
          >
            <Copy className="w-3.5 h-3.5 mr-1.5" /> কপি
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={resend}
            disabled={busy}
            className="border-amber-300 text-amber-800 hover:bg-amber-100"
          >
            <RefreshCcw className={`w-3.5 h-3.5 mr-1.5 ${busy ? 'animate-spin' : ''}`} />
            {expired ? 'নতুন OTP' : 'Resend'}
          </Button>
        </div>

        <p className="text-[11px] text-amber-700/70">
          রাইডার পৌঁছালে এই ৪-ডিজিট কোড দিন — তারপরই অর্ডার "Delivered" হবে।
        </p>
      </CardContent>
    </Card>
  );
}
