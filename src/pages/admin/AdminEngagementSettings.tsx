import { useEffect, useState } from 'react';
import { useEngagementSettings, useUpdateEngagementSettings, EngagementSettings } from '@/hooks/useEngagement';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

const FEATURES: { key: string; emoji: string }[] = [
  { key: 'referral', emoji: '🎁' },
  { key: 'registration', emoji: '🍽️' },
  { key: 'rider', emoji: '🛵' },
  { key: 'partner', emoji: '🤝' },
  { key: 'donation', emoji: '❤️' },
  { key: 'green', emoji: '🌱' },
  { key: 'member_offers', emoji: '⭐' },
];

export default function AdminEngagementSettings() {
  const { data, isLoading } = useEngagementSettings();
  const update = useUpdateEngagementSettings();
  const [form, setForm] = useState<EngagementSettings | null>(null);
  useEffect(() => { if (data) setForm(data); }, [data]);

  if (isLoading || !form) return <div className="p-6 flex justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  const set = (p: Partial<EngagementSettings>) => setForm({ ...form, ...p });

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Engagement সেটিংস</h1>
        <p className="text-sm text-muted-foreground">৭টি growth ফিচারের কন্ট্রোল। পরিবর্তন রিয়েল-টাইমে কাস্টমার অ্যাপে যাবে।</p>
      </div>

      {FEATURES.map(({ key, emoji }) => {
        const enabledKey = `${key}_enabled` as keyof EngagementSettings;
        const labelKey = `${key}_label` as keyof EngagementSettings;
        const descKey = `${key}_description` as keyof EngagementSettings;
        return (
          <Card key={key}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-base">{emoji} {(form as any)[labelKey]}</CardTitle>
              <Switch checked={(form as any)[enabledKey]} onCheckedChange={(v) => set({ [enabledKey]: v } as any)} />
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <label className="text-xs font-medium">লেবেল</label>
                <Input value={(form as any)[labelKey]} onChange={(e) => set({ [labelKey]: e.target.value } as any)} />
              </div>
              <div>
                <label className="text-xs font-medium">বিবরণ</label>
                <Input value={(form as any)[descKey]} onChange={(e) => set({ [descKey]: e.target.value } as any)} />
              </div>
              {key === 'referral' && (
                <div className="grid grid-cols-3 gap-2">
                  <div><label className="text-xs">Referrer bonus</label><Input type="number" value={form.referral_referrer_bonus} onChange={(e) => set({ referral_referrer_bonus: +e.target.value })} /></div>
                  <div><label className="text-xs">Referee bonus</label><Input type="number" value={form.referral_referee_bonus} onChange={(e) => set({ referral_referee_bonus: +e.target.value })} /></div>
                  <div><label className="text-xs">Min order ৳</label><Input type="number" value={form.referral_min_order} onChange={(e) => set({ referral_min_order: +e.target.value })} /></div>
                </div>
              )}
              {key === 'donation' && (
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="text-xs">Quick amounts (comma)</label><Input value={(form.donation_quick_amounts || []).join(',')} onChange={(e) => set({ donation_quick_amounts: e.target.value.split(',').map(s => +s.trim()).filter(Boolean) })} /></div>
                  <div><label className="text-xs">bKash নাম্বার</label><Input value={form.donation_bkash_number} onChange={(e) => set({ donation_bkash_number: e.target.value })} /></div>
                </div>
              )}
              {key === 'green' && (
                <div className="grid grid-cols-2 gap-2">
                  <div><label className="text-xs">প্রতি skip-এ পয়েন্ট</label><Input type="number" value={form.green_points_per_skip} onChange={(e) => set({ green_points_per_skip: +e.target.value })} /></div>
                  <div><label className="text-xs">প্রতি পয়েন্ট = কত ৳ (অর্ডারে ব্যবহারের জন্য)</label><Input type="number" step="0.1" value={form.green_points_to_bdt ?? 1} onChange={(e) => set({ green_points_to_bdt: +e.target.value })} /></div>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      <div className="sticky bottom-0 bg-background border-t py-3">
        <Button onClick={() => update.mutate(form)} disabled={update.isPending} className="w-full">
          {update.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}সংরক্ষণ
        </Button>
      </div>
    </div>
  );
}
