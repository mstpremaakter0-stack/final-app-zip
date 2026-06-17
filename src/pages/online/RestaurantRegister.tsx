import { useState } from 'react';
import MorePageShell from './MorePageShell';
import { useEngagementSettings, useSubmitApplication } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, Upload, CheckCircle, X } from 'lucide-react';
import { toast } from 'sonner';

export default function RestaurantRegister() {
  const { data: s } = useEngagementSettings();
  const submit = useSubmitApplication('restaurant_applications');
  const [done, setDone] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [docs, setDocs] = useState<string[]>([]);
  const [form, setForm] = useState({ owner_name: '', phone: '', email: '', restaurant_name: '', address: '', cuisine_type: '' });

  const upload = async (file: File) => {
    setUploading(true);
    const path = `restaurant/${Date.now()}-${file.name.replace(/[^\w.]/g, '_')}`;
    const { error } = await supabase.storage.from('applications-docs').upload(path, file);
    setUploading(false);
    if (error) { toast.error('আপলোড ব্যর্থ'); return; }
    setDocs([...docs, path]);
    toast.success('আপলোড হয়েছে');
  };

  const submitForm = () => {
    if (!form.owner_name || !form.phone || !form.restaurant_name || !form.address) {
      toast.error('সব ফিল্ড পূরণ করুন'); return;
    }
    submit.mutate({ ...form, doc_urls: docs }, { onSuccess: () => setDone(true) });
  };

  if (done) return (
    <MorePageShell title={s?.registration_label || 'রেস্টুরেন্ট রেজিস্টার'}>
      <Card className="p-6 text-center">
        <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-3" />
        <h2 className="font-bold text-lg">আবেদন গ্রহণ করা হয়েছে</h2>
        <p className="text-sm text-muted-foreground mt-2">আমাদের টিম ৪৮ ঘণ্টার মধ্যে আপনার সাথে যোগাযোগ করবে।</p>
      </Card>
    </MorePageShell>
  );

  return (
    <MorePageShell title={s?.registration_label || 'রেস্টুরেন্ট রেজিস্টার'}>
      <p className="text-sm text-muted-foreground mb-3">{s?.registration_description}</p>
      <Card className="p-4 space-y-3">
        <div><label className="text-xs font-medium">মালিকের নাম *</label><Input value={form.owner_name} onChange={(e) => setForm({ ...form, owner_name: e.target.value })} /></div>
        <div><label className="text-xs font-medium">ফোন *</label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="01XXXXXXXXX" /></div>
        <div><label className="text-xs font-medium">ইমেইল</label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div><label className="text-xs font-medium">রেস্টুরেন্টের নাম *</label><Input value={form.restaurant_name} onChange={(e) => setForm({ ...form, restaurant_name: e.target.value })} /></div>
        <div><label className="text-xs font-medium">ঠিকানা *</label><Textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} rows={2} /></div>
        <div><label className="text-xs font-medium">cuisine type</label><Input value={form.cuisine_type} onChange={(e) => setForm({ ...form, cuisine_type: e.target.value })} placeholder="Bangladeshi, Chinese, Italian..." /></div>

        <div>
          <label className="text-xs font-medium">ডকুমেন্ট (ট্রেড লাইসেন্স, NID)</label>
          <label className="mt-1 flex items-center justify-center gap-2 border-2 border-dashed rounded-lg p-3 cursor-pointer hover:bg-gray-50">
            <Upload className="w-4 h-4" /><span className="text-sm">{uploading ? 'আপলোড হচ্ছে...' : 'ফাইল বেছে নিন'}</span>
            <input type="file" className="hidden" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} accept="image/*,.pdf" />
          </label>
          {docs.map((d, i) => (
            <div key={i} className="text-xs mt-1 flex items-center gap-2 bg-green-50 px-2 py-1 rounded">
              <CheckCircle className="w-3 h-3 text-green-600" />ফাইল {i + 1}
              <button onClick={() => setDocs(docs.filter((_, x) => x !== i))}><X className="w-3 h-3" /></button>
            </div>
          ))}
        </div>

        <Button onClick={submitForm} disabled={submit.isPending} className="w-full">
          {submit.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}আবেদন জমা দিন
        </Button>
      </Card>
    </MorePageShell>
  );
}
