import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Clock, Loader2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { SkeletonPageHeader, SkeletonCard } from '@/components/admin/AdminSkeleton';

const AdminHappyHour = () => {
  const qc = useQueryClient();
  const [enabled, setEnabled] = useState(false);
  const [start, setStart] = useState('15:00');
  const [end, setEnd] = useState('17:00');
  const [discount, setDiscount] = useState(10);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['platform-settings-hh'],
    queryFn: async () => {
      const { data, error } = await supabase.from('platform_settings').select('*').eq('id', 1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (settings) {
      setEnabled(settings.happy_hour_enabled);
      setStart((settings.happy_hour_start as string).slice(0, 5));
      setEnd((settings.happy_hour_end as string).slice(0, 5));
      setDiscount(Number(settings.happy_hour_discount_percent));
    }
  }, [settings]);

  const save = useMutation({
    mutationFn: async () => {
      if (discount < 0 || discount > 90) throw new Error('Discount 0-90% er moddhe hote hobe');
      const { error } = await supabase.from('platform_settings').update({
        happy_hour_enabled: enabled,
        happy_hour_start: start + ':00',
        happy_hour_end: end + ':00',
        happy_hour_discount_percent: discount,
      }).eq('id', 1);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: 'Saved ✅', description: 'Happy Hour settings updated.' });
      qc.invalidateQueries({ queryKey: ['platform-settings-hh'] });
      qc.invalidateQueries({ queryKey: ['happy-hour'] });
    },
    onError: (e: Error) => toast({ title: 'Failed', description: e.message, variant: 'destructive' }),
  });

  if (isLoading) return (
    <div className="p-4 md:p-6 max-w-2xl">
      <SkeletonPageHeader />
      <SkeletonCard />
    </div>
  );

  return (
    <div className="p-4 md:p-6 max-w-2xl">
      <div className="flex items-center gap-2 mb-1">
        <Clock className="w-6 h-6 text-primary" />
        <h2 className="text-2xl font-extrabold">Happy Hour (Global Default)</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6">
        Off-peak hours-e auto discount. Owner ra nije nije override korte parbe Branding page theke.
      </p>

      <Card className="p-5 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <Label className="font-bold">Happy Hour enable</Label>
            <p className="text-xs text-muted-foreground">Bondo thakle kono restaurant override na korle discount nai.</p>
          </div>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="start" className="text-xs">Start time (Asia/Dhaka)</Label>
            <Input id="start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="end" className="text-xs">End time</Label>
            <Input id="end" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>

        <div>
          <Label htmlFor="discount" className="text-xs">Discount %</Label>
          <Input id="discount" type="number" min={0} max={90} value={discount} onChange={(e) => setDiscount(Number(e.target.value) || 0)} />
          <p className="text-[10px] text-muted-foreground mt-1">Default 10%. Max 90%.</p>
        </div>

        <Button onClick={() => save.mutate()} disabled={save.isPending} className="w-full">
          {save.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving...</> : 'Save'}
        </Button>
      </Card>

      <Card className="p-4 mt-4 bg-primary/5 border-primary/20">
        <p className="text-xs">
          <strong>Kivabe kaj kore?</strong> Customer menu khulle, prottek item-er upor jodi happy hour active thake, original price kete discounted price dekhabe + "🔥 Happy Hour" badge.
        </p>
      </Card>
    </div>
  );
};

export default AdminHappyHour;
