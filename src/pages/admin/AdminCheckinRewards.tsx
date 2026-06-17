import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { Loader2, Save, Wallet } from 'lucide-react';

interface Settings {
  enabled: boolean;
  days_count: number;
  rewards: number[];
  cycle_after_complete: boolean;
}

export default function AdminCheckinRewards() {
  const [s, setS] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase
        .from('checkin_settings' as any)
        .select('enabled, days_count, rewards, cycle_after_complete')
        .eq('id', 1)
        .maybeSingle();
      if (error) toast.error(error.message);
      if (data) setS(data as any);
      setLoading(false);
    })();
  }, []);

  if (loading || !s) return <div className="p-6"><Loader2 className="animate-spin" /></div>;

  const setDays = (n: number) => {
    const days = Math.max(1, Math.min(30, n || 1));
    const rewards = [...s.rewards];
    while (rewards.length < days) rewards.push(rewards[rewards.length - 1] ?? 10);
    rewards.length = days;
    setS({ ...s, days_count: days, rewards });
  };
  const setReward = (i: number, v: number) => {
    const rewards = [...s.rewards];
    rewards[i] = Math.max(0, v || 0);
    setS({ ...s, rewards });
  };

  const save = async () => {
    setSaving(true);
    const { error } = await supabase
      .from('checkin_settings' as any)
      .update({
        enabled: s.enabled,
        days_count: s.days_count,
        rewards: s.rewards.slice(0, s.days_count),
        cycle_after_complete: s.cycle_after_complete,
      })
      .eq('id', 1);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success('চেক-ইন সেটিংস সংরক্ষণ হয়েছে');
  };

  const total = s.rewards.slice(0, s.days_count).reduce((a, b) => a + (b || 0), 0);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold">দৈনিক চেক-ইন রিওয়ার্ড</h1>
        <p className="text-sm text-muted-foreground">কাস্টমার অনলাইন পেজে কত দিন চেক-ইন করবে এবং প্রতি দিন কত টাকা পাবে — এখান থেকে কন্ট্রোল করুন।</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Wallet className="w-4 h-4" /> সাধারণ সেটিংস</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label className="font-bold">চেক-ইন ফিচার চালু</Label>
              <p className="text-xs text-muted-foreground">বন্ধ করলে অনলাইন পেজে কার্ড দেখাবে না</p>
            </div>
            <Switch checked={s.enabled} onCheckedChange={(v) => setS({ ...s, enabled: v })} />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <Label className="font-bold">সাইকেল রিপিট</Label>
              <p className="text-xs text-muted-foreground">শেষ দিন কম্পলিট হলে আবার দিন ১ থেকে শুরু</p>
            </div>
            <Switch checked={s.cycle_after_complete} onCheckedChange={(v) => setS({ ...s, cycle_after_complete: v })} />
          </div>

          <div>
            <Label className="font-bold">কত দিনের সাইকেল (১-৩০)</Label>
            <div className="flex gap-2 mt-1">
              <Input type="number" min={1} max={30} value={s.days_count} onChange={(e) => setDays(parseInt(e.target.value))} className="w-32" />
              {[7, 10, 15, 20, 30].map((n) => (
                <Button key={n} type="button" variant="outline" size="sm" onClick={() => setDays(n)}>{n} দিন</Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">প্রতি দিনের রিওয়ার্ড (৳) · মোট ৳{total}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {Array.from({ length: s.days_count }).map((_, i) => (
              <div key={i} className="border rounded-lg p-2">
                <Label className="text-xs text-muted-foreground">দিন {i + 1}</Label>
                <Input
                  type="number"
                  min={0}
                  value={s.rewards[i] ?? 0}
                  onChange={(e) => setReward(i, parseInt(e.target.value))}
                  className="h-9"
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Button onClick={save} disabled={saving} className="w-full">
        {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
        সংরক্ষণ করুন
      </Button>
    </div>
  );
}
