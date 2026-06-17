import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Globe, Save, QrCode } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

const normalizePublicAppLink = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = url.hostname.toLowerCase();
    const isEditorUrl = host === 'localhost' || host === '127.0.0.1';

    if (isEditorUrl) return null;
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
};

/**
 * Super-admin editor for global app branding shown on customer receipts.
 * Live-previews a QR for the configured app link.
 */
export const AppSettingsCard = () => {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-app-settings'],
    queryFn: async () => {
      const { data } = await supabase.from('platform_settings')
        .select('app_name, app_tagline, app_link').eq('id', 1).maybeSingle();
      return data as { app_name: string | null; app_tagline: string | null; app_link: string | null } | null;
    },
  });

  const [appName, setAppName] = useState('');
  const [appTagline, setAppTagline] = useState('');
  const [appLink, setAppLink] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    setAppName(data.app_name || 'Flavor!');
    setAppTagline(data.app_tagline || '');
    setAppLink(data.app_link || '');
  }, [data]);

  useEffect(() => {
    const trimmed = appLink.trim();
    if (!trimmed) { setQr(null); return; }
    QRCode.toDataURL(trimmed, { margin: 1, width: 220, color: { dark: '#111827', light: '#ffffff' } })
      .then(setQr).catch(() => setQr(null));
  }, [appLink]);

  const save = async () => {
    const normalizedAppLink = normalizePublicAppLink(appLink);
    if (appLink.trim() && !normalizedAppLink) {
      return toast({ title: 'Valid public link দিন', description: 'Editor / preview link এখানে দেয়া যাবে না। published site বা custom domain দিন।', variant: 'destructive' });
    }

    setSaving(true);
    const { error } = await supabase.from('platform_settings').update({
      app_name: appName.trim() || 'Flavor!',
      app_tagline: appTagline.trim() || null,
      app_link: normalizedAppLink,
    }).eq('id', 1);
    setSaving(false);
    if (error) return toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
    toast({ title: '✅ App settings updated', description: 'Customer receipts will now show this branding.' });
    qc.invalidateQueries({ queryKey: ['admin-app-settings'] });
    qc.invalidateQueries({ queryKey: ['platform-app-settings'] });
  };

  return (
    <Card className="p-5 mb-6">
      <div className="flex items-center gap-2 mb-1">
        <Globe className="w-5 h-5 text-primary" />
        <h3 className="font-bold text-lg">App Branding & Receipt QR</h3>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        These appear at the bottom of every customer's downloaded digital receipt.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-5">
        <div className="space-y-3">
          <div>
            <Label htmlFor="app-name" className="text-xs">App Name</Label>
            <Input
              id="app-name" value={appName} onChange={(e) => setAppName(e.target.value)}
              placeholder="Flavor!" disabled={isLoading}
            />
          </div>
          <div>
            <Label htmlFor="app-tagline" className="text-xs">Tagline / Short Note</Label>
            <Input
              id="app-tagline" value={appTagline} onChange={(e) => setAppTagline(e.target.value)}
              placeholder="Smart QR Ordering · Bangladesh's favourite" disabled={isLoading}
            />
          </div>
          <div>
            <Label htmlFor="app-link" className="text-xs">App Link (will be encoded in receipt QR)</Label>
            <Input
              id="app-link" value={appLink} onChange={(e) => setAppLink(e.target.value)}
              placeholder="https://flavor.app" disabled={isLoading} type="url"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              Customers can scan this QR from their receipt to install/visit the app.
            </p>
          </div>
          <Button onClick={save} disabled={saving || isLoading} className="w-full md:w-auto">
            <Save className="w-4 h-4 mr-2" />
            {saving ? 'Saving...' : 'Save App Settings'}
          </Button>
        </div>

        <div className="flex flex-col items-center justify-start">
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground mb-2 flex items-center gap-1">
            <QrCode className="w-3 h-3" /> Live Preview
          </div>
          {qr ? (
            <img src={qr} alt="App QR preview" className="w-40 h-40 rounded-xl border-2 border-border bg-background p-2" loading="lazy" decoding="async"/>
          ) : (
            <div className="w-40 h-40 rounded-xl border-2 border-dashed border-border grid place-items-center text-center px-3">
              <p className="text-[10px] text-muted-foreground">Enter a valid link to generate QR</p>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};
