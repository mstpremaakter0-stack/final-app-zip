import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Copy, ExternalLink, QrCode, Share2, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

export default function AdminMasterLink() {
  const [origin] = useState(() => (typeof window !== 'undefined' ? window.location.origin : ''));
  const masterUrl = `${origin}/order`;
  const trackUrl = `${origin}/order/track`;
  const riderUrl = `${origin}/rider/login`;
  const [radius, setRadius] = useState<number>(5);
  const [savingRadius, setSavingRadius] = useState(false);

  useEffect(() => {
    supabase.from('platform_settings').select('online_max_radius_km').eq('id', 1).maybeSingle()
      .then(({ data }) => { if (data?.online_max_radius_km != null) setRadius(Number(data.online_max_radius_km)); });
  }, []);

  const saveRadius = async () => {
    setSavingRadius(true);
    const { error } = await supabase.from('platform_settings')
      .update({ online_max_radius_km: radius, updated_at: new Date().toISOString() }).eq('id', 1);
    setSavingRadius(false);
    if (error) toast.error(error.message); else toast.success(`Max radius সেট: ${radius} km`);
  };

  const copy = (v: string) => {
    navigator.clipboard.writeText(v);
    toast.success('Copied to clipboard');
  };

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Flavor! Online Order', text: 'Order food online', url: masterUrl });
      } else {
        copy(masterUrl);
      }
    } catch { /* user cancelled */ }
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">🌐 Master Online Link</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Public food-delivery hub showing all online-enabled restaurants. <br />
          <strong className="text-foreground">Only super admins can see this link.</strong> Restaurant owners do not have access.
        </p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Customer Master Link</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input value={masterUrl} readOnly className="font-mono text-sm" />
            <Button onClick={() => copy(masterUrl)} variant="outline" size="icon"><Copy className="h-4 w-4" /></Button>
            <Button onClick={share} variant="outline" size="icon"><Share2 className="h-4 w-4" /></Button>
            <Button asChild variant="outline" size="icon"><a href={masterUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Share this single link with all customers. They will see every online-enabled restaurant and can order without signing up — sign-up is only required at checkout.
          </p>

          <div className="bg-muted rounded-lg p-3 flex items-center justify-center">
            <img
              alt="QR code"
              className="w-44 h-44 bg-white p-2 rounded"
              src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(masterUrl)}`}
            />
          </div>
          <p className="text-[11px] text-center text-muted-foreground flex items-center justify-center gap-1">
            <QrCode className="h-3 w-3" /> Customers can scan to open the food hub instantly
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><MapPin className="h-4 w-4 text-primary" /> Customer Visibility Radius</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Customers will only see restaurants within this distance from their current location.
          </p>
          <div className="flex items-center gap-3">
            <Slider value={[radius]} min={1} max={50} step={1} onValueChange={(v) => setRadius(v[0])} className="flex-1" />
            <span className="font-bold text-primary w-16 text-right">{radius} km</span>
          </div>
          <Button onClick={saveRadius} disabled={savingRadius} className="w-full">
            {savingRadius ? 'Saving...' : 'Save radius'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Order Tracking Link</CardTitle></CardHeader>
        <CardContent className="flex gap-2">
          <Input value={trackUrl} readOnly className="font-mono text-sm" />
          <Button onClick={() => copy(trackUrl)} variant="outline" size="icon"><Copy className="h-4 w-4" /></Button>
        </CardContent>
      </Card>

      <Card className="border-pink-400">
        <CardHeader><CardTitle className="text-base">🛵 Rider App Master Link</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input value={riderUrl} readOnly className="font-mono text-sm" />
            <Button onClick={() => copy(riderUrl)} variant="outline" size="icon"><Copy className="h-4 w-4" /></Button>
            <Button asChild variant="outline" size="icon"><a href={riderUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>
          </div>
          <div className="bg-muted rounded-lg p-3 flex items-center justify-center">
            <img alt="Rider QR" className="w-44 h-44 bg-white p-2 rounded"
              src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(riderUrl)}`} />
          </div>
          <p className="text-xs text-muted-foreground">
            Riders এই link দিয়ে login/signup করবে। Mobile dark-themed PWA — back button দিয়ে Flavor app এ যেতে পারবে না।
          </p>
        </CardContent>
      </Card>

      <Card className="border-amber-300 bg-amber-50">
        <CardContent className="p-4 text-sm">
          <p className="font-semibold text-amber-900">⚠️ Owner visibility</p>
          <p className="text-amber-800 mt-1 text-xs">
            Restaurant owners can only manage their own online menu inside their dashboard. They cannot view, share, or access this master link.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
