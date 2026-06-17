import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LineChart, Save } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

/**
 * Super-admin: configure marketing tracking pixels (Meta + Google).
 * Once saved, scripts auto-load on every public page via TrackingPixelsLoader.
 */
export const TrackingPixelsCard = () => {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-tracking-pixels'],
    queryFn: async () => {
      const { data } = await supabase.from('platform_settings')
        .select('fb_pixel_id, ga_measurement_id, gtm_container_id').eq('id', 1).maybeSingle();
      return data as { fb_pixel_id: string | null; ga_measurement_id: string | null; gtm_container_id: string | null } | null;
    },
  });

  const [fb, setFb] = useState('');
  const [ga, setGa] = useState('');
  const [gtm, setGtm] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    setFb(data.fb_pixel_id || '');
    setGa(data.ga_measurement_id || '');
    setGtm(data.gtm_container_id || '');
  }, [data]);

  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from('platform_settings').update({
      fb_pixel_id: fb.trim() || null,
      ga_measurement_id: ga.trim() || null,
      gtm_container_id: gtm.trim() || null,
    }).eq('id', 1);
    setSaving(false);
    if (error) return toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
    toast({ title: '✅ Tracking pixels updated', description: 'Reload the public site to see them in action.' });
    qc.invalidateQueries({ queryKey: ['admin-tracking-pixels'] });
    qc.invalidateQueries({ queryKey: ['platform-tracking-pixels'] });
  };

  return (
    <Card className="p-5 mb-6">
      <div className="flex items-center gap-2 mb-1">
        <LineChart className="w-5 h-5 text-primary" />
        <h3 className="font-bold text-lg">Marketing Tracking Pixels</h3>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        Add IDs only — scripts will auto-load on every public-facing page (menu, reviews, etc.). Leave blank to disable.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <Label htmlFor="fb-pixel" className="text-xs flex items-center gap-1">
            <span className="text-blue-600 font-bold">f</span> Facebook Pixel ID
          </Label>
          <Input
            id="fb-pixel" value={fb} onChange={(e) => setFb(e.target.value)}
            placeholder="123456789012345" disabled={isLoading} inputMode="numeric"
          />
          <p className="text-[10px] text-muted-foreground mt-1">From Meta Events Manager.</p>
        </div>
        <div>
          <Label htmlFor="ga-id" className="text-xs flex items-center gap-1">
            <span className="text-orange-500 font-bold">G</span> Google Analytics 4 ID
          </Label>
          <Input
            id="ga-id" value={ga} onChange={(e) => setGa(e.target.value)}
            placeholder="G-XXXXXXXXXX" disabled={isLoading}
          />
          <p className="text-[10px] text-muted-foreground mt-1">GA4 Measurement ID.</p>
        </div>
        <div>
          <Label htmlFor="gtm-id" className="text-xs flex items-center gap-1">
            <span className="text-green-600 font-bold">T</span> Google Tag Manager ID
          </Label>
          <Input
            id="gtm-id" value={gtm} onChange={(e) => setGtm(e.target.value)}
            placeholder="GTM-XXXXXXX" disabled={isLoading}
          />
          <p className="text-[10px] text-muted-foreground mt-1">Optional — GTM container.</p>
        </div>
      </div>

      <Button onClick={save} disabled={saving || isLoading} className="mt-4 w-full md:w-auto">
        <Save className="w-4 h-4 mr-2" />
        {saving ? 'Saving...' : 'Save Tracking IDs'}
      </Button>
    </Card>
  );
};
