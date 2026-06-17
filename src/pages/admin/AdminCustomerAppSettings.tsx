import { useEffect, useState } from 'react';
import { useCustomerAppSettings, useUpdateCustomerAppSettings, CustomerAppSettings } from '@/hooks/useCustomerAppSettings';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';

const TOGGLE_ROWS: { key: keyof CustomerAppSettings; labelKey: keyof CustomerAppSettings; subKey?: keyof CustomerAppSettings }[] = [
  { key: 'senior_mode_enabled', labelKey: 'senior_mode_label', subKey: 'senior_mode_sub' },
  { key: 'show_images_enabled', labelKey: 'show_images_label' },
  { key: 'cache_clear_enabled', labelKey: 'cache_clear_label' },
  { key: 'wifi_autoupdate_enabled', labelKey: 'wifi_autoupdate_label' },
  { key: 'network_diag_enabled', labelKey: 'network_diag_label' },
  { key: 'privacy_enabled', labelKey: 'privacy_label' },
  { key: 'data_collection_enabled', labelKey: 'data_collection_label' },
  { key: 'third_party_enabled', labelKey: 'third_party_label' },
  { key: 'general_enabled', labelKey: 'general_label', subKey: 'general_sub' },
  { key: 'about_enabled', labelKey: 'about_label' },
  { key: 'hotline_enabled', labelKey: 'hotline_label' },
];

export default function AdminCustomerAppSettings() {
  const { data, isLoading } = useCustomerAppSettings();
  const update = useUpdateCustomerAppSettings();
  const [form, setForm] = useState<CustomerAppSettings | null>(null);

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  if (isLoading || !form) {
    return (
      <div className="p-6 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const set = (patch: Partial<CustomerAppSettings>) => setForm({ ...form, ...patch });
  const save = () => update.mutate(form);

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold">কাস্টমার অ্যাপ সেটিংস</h1>
        <p className="text-sm text-muted-foreground">কাস্টমার অ্যাপের ⚙️ সেটিংস শীটে যা দেখাবে তা এখান থেকে নিয়ন্ত্রণ করুন। পরিবর্তন রিয়েল-টাইমে কাস্টমারদের কাছে পৌঁছাবে।</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">সাধারণ তথ্য</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div>
            <label className="text-xs font-medium">অ্যাপ ভার্সন</label>
            <Input value={form.app_version} onChange={(e) => set({ app_version: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium">হটলাইন নাম্বার</label>
            <Input value={form.hotline_phone} onChange={(e) => set({ hotline_phone: e.target.value })} />
          </div>
          <div>
            <label className="text-xs font-medium">Flavor সম্পর্কে টেক্সট</label>
            <Textarea value={form.about_text} onChange={(e) => set({ about_text: e.target.value })} rows={2} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">তালিকার আইটেমসমূহ (চালু/বন্ধ + লেবেল)</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {TOGGLE_ROWS.map((r) => (
            <div key={r.key} className="border rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <Input
                  value={(form as any)[r.labelKey]}
                  onChange={(e) => set({ [r.labelKey]: e.target.value } as any)}
                  className="flex-1 font-medium"
                />
                <Switch
                  checked={(form as any)[r.key]}
                  onCheckedChange={(v) => set({ [r.key]: v } as any)}
                />
              </div>
              {r.subKey && (
                <Input
                  value={(form as any)[r.subKey]}
                  onChange={(e) => set({ [r.subKey!]: e.target.value } as any)}
                  placeholder="সাব-টেক্সট"
                  className="text-xs"
                />
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">ইনফো টেক্সট (ক্লিক করলে যা দেখাবে) + আইকন</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-[11px] text-muted-foreground">আইকনে ইমোজি (যেমন 🛡️) বা যেকোনো টেক্সট দিতে পারেন। কাস্টমার অ্যাপে রিয়েল-টাইম আপডেট হবে।</p>
          <div>
            <label className="text-xs font-medium">প্রাইভেসি ম্যানেজমেন্ট</label>
            <div className="flex gap-2 mb-2">
              <Input value={(form as any).privacy_icon || ''} onChange={(e) => set({ privacy_icon: e.target.value } as any)} placeholder="আইকন/ইমোজি 🛡️" className="w-32 text-center" />
              <Input value={form.privacy_label} onChange={(e) => set({ privacy_label: e.target.value })} placeholder="লেবেল" className="flex-1" />
            </div>
            <Textarea value={form.privacy_text} onChange={(e) => set({ privacy_text: e.target.value })} rows={2} placeholder="ক্লিক করলে যা দেখাবে" />
          </div>
          <div>
            <label className="text-xs font-medium">ব্যক্তিগত তথ্য সংগ্রহ</label>
            <div className="flex gap-2 mb-2">
              <Input value={(form as any).data_collection_icon || ''} onChange={(e) => set({ data_collection_icon: e.target.value } as any)} placeholder="আইকন/ইমোজি 📋" className="w-32 text-center" />
              <Input value={form.data_collection_label} onChange={(e) => set({ data_collection_label: e.target.value })} placeholder="লেবেল" className="flex-1" />
            </div>
            <Textarea value={form.data_collection_text} onChange={(e) => set({ data_collection_text: e.target.value })} rows={2} />
          </div>
          <div>
            <label className="text-xs font-medium">তৃতীয় পক্ষের তথ্য শেয়ারিং</label>
            <div className="flex gap-2 mb-2">
              <Input value={(form as any).third_party_icon || ''} onChange={(e) => set({ third_party_icon: e.target.value } as any)} placeholder="আইকন/ইমোজি 🔗" className="w-32 text-center" />
              <Input value={form.third_party_label} onChange={(e) => set({ third_party_label: e.target.value })} placeholder="লেবেল" className="flex-1" />
            </div>
            <Textarea value={form.third_party_text} onChange={(e) => set({ third_party_text: e.target.value })} rows={2} />
          </div>
          <div>
            <label className="text-xs font-medium">সাধারণ</label>
            <Textarea value={form.general_text} onChange={(e) => set({ general_text: e.target.value })} rows={2} />
          </div>
        </CardContent>
      </Card>

      <div className="sticky bottom-0 bg-background border-t py-3 -mx-4 px-4 md:-mx-6 md:px-6">
        <Button onClick={save} disabled={update.isPending} className="w-full">
          {update.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          সংরক্ষণ করুন
        </Button>
      </div>
    </div>
  );
}
