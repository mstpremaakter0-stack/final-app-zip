import { useState } from 'react';
import MorePageShell from './MorePageShell';
import { useEngagementSettings, useSubmitApplication } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';

export default function BecomePartner() {
  const { data: s } = useEngagementSettings();
  const submit = useSubmitApplication('partner_applications');
  const [done, setDone] = useState(false);
  const [form, setForm] = useState<any>({ name: '', phone: '', email: '', company: '', partnership_type: 'investor', message: '' });

  const submitForm = () => {
    if (!form.name || !form.phone) { toast.error('নাম ও ফোন দিন'); return; }
    submit.mutate(form, { onSuccess: () => setDone(true) });
  };

  if (done) return (
    <MorePageShell title={s?.partner_label || 'পার্টনার হোন'}>
      <Card className="p-6 text-center">
        <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-3" />
        <h2 className="font-bold text-lg">ধন্যবাদ!</h2>
        <p className="text-sm text-muted-foreground mt-2">আমরা শীঘ্রই যোগাযোগ করব।</p>
      </Card>
    </MorePageShell>
  );

  return (
    <MorePageShell title={s?.partner_label || 'পার্টনার হোন'}>
      <p className="text-sm text-muted-foreground mb-3">{s?.partner_description}</p>
      <Card className="p-4 space-y-3">
        <div><label className="text-xs font-medium">নাম *</label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
        <div><label className="text-xs font-medium">ফোন *</label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div><label className="text-xs font-medium">ইমেইল</label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
        <div><label className="text-xs font-medium">কোম্পানি</label><Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} /></div>
        <div>
          <label className="text-xs font-medium">অংশীদারিত্বের ধরন</label>
          <Select value={form.partnership_type} onValueChange={(v) => setForm({ ...form, partnership_type: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="investor">ইনভেস্টর</SelectItem>
              <SelectItem value="franchise">ফ্র্যাঞ্চাইজি</SelectItem>
              <SelectItem value="distributor">ডিস্ট্রিবিউটর</SelectItem>
              <SelectItem value="technology">টেকনোলজি</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div><label className="text-xs font-medium">বার্তা</label><Textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} rows={3} placeholder="আপনার প্রস্তাব বিস্তারিত লিখুন..." /></div>
        <Button onClick={submitForm} disabled={submit.isPending} className="w-full">
          {submit.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}আবেদন জমা দিন
        </Button>
      </Card>
    </MorePageShell>
  );
}
