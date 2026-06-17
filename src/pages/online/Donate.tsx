import { useState } from 'react';
import MorePageShell from './MorePageShell';
import { useEngagementSettings, useSubmitApplication } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Heart, Loader2, CheckCircle, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { getCustomerAccount } from '@/lib/customerAccount';

export default function Donate() {
  const { data: s } = useEngagementSettings();
  const submit = useSubmitApplication('donations');
  const acc = getCustomerAccount();
  const [done, setDone] = useState(false);
  const [form, setForm] = useState<any>({
    donor_name: acc?.name || '',
    phone: acc?.phone || '',
    amount: 100,
    payment_method: 'bkash',
    trx_id: '',
    message: '',
  });

  const submitForm = () => {
    if (!form.amount || form.amount < 10) { toast.error('সর্বনিম্ন ৳১০'); return; }
    if (!form.trx_id) { toast.error('TrxID দিন'); return; }
    submit.mutate(form, { onSuccess: () => setDone(true) });
  };

  if (done) return (
    <MorePageShell title={s?.donation_label || 'দান'}>
      <Card className="p-6 text-center">
        <Heart className="w-16 h-16 text-red-500 mx-auto mb-3 fill-red-500" />
        <h2 className="font-bold text-lg">ধন্যবাদ আপনার দানের জন্য!</h2>
        <p className="text-sm text-muted-foreground mt-2">যাচাইয়ের পর আপনার দান নিশ্চিত করা হবে।</p>
      </Card>
    </MorePageShell>
  );

  const quick = s?.donation_quick_amounts || [50, 100, 200, 500];

  return (
    <MorePageShell title={s?.donation_label || 'দান করুন'}>
      <Card className="p-5 bg-gradient-to-br from-red-500 to-pink-600 text-white text-center mb-3">
        <Heart className="w-12 h-12 mx-auto mb-2 fill-white" />
        <p className="text-sm opacity-90">{s?.donation_description}</p>
      </Card>

      <Card className="p-4 space-y-3">
        <div>
          <label className="text-xs font-medium">পরিমাণ *</label>
          <div className="grid grid-cols-4 gap-2 mt-1">
            {quick.map((amt) => (
              <button key={amt} onClick={() => setForm({ ...form, amount: amt })}
                className={`py-2 rounded-lg border text-sm font-bold ${form.amount === amt ? 'bg-primary text-white border-primary' : 'bg-white'}`}>
                ৳{amt}
              </button>
            ))}
          </div>
          <Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: +e.target.value })} className="mt-2" placeholder="অন্য পরিমাণ" />
        </div>

        <div className="bg-pink-50 border border-pink-200 rounded-lg p-3">
          <p className="text-xs font-bold text-pink-900">bKash পেমেন্ট</p>
          <div className="flex items-center justify-between mt-1">
            <span className="font-mono text-sm">{s?.donation_bkash_number}</span>
            <button onClick={() => { navigator.clipboard.writeText(s?.donation_bkash_number || ''); toast.success('কপি হয়েছে'); }}><Copy className="w-4 h-4" /></button>
          </div>
          <p className="text-[10px] text-pink-800 mt-1">Send Money করে TrxID নিচে দিন</p>
        </div>

        <div><label className="text-xs font-medium">আপনার নাম</label><Input value={form.donor_name} onChange={(e) => setForm({ ...form, donor_name: e.target.value })} placeholder="(Anonymous চাইলে খালি রাখুন)" /></div>
        <div><label className="text-xs font-medium">ফোন</label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
        <div><label className="text-xs font-medium">TrxID *</label><Input value={form.trx_id} onChange={(e) => setForm({ ...form, trx_id: e.target.value })} placeholder="bKash TrxID" /></div>
        <div><label className="text-xs font-medium">বার্তা</label><Textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} rows={2} /></div>

        <Button onClick={submitForm} disabled={submit.isPending} className="w-full">
          {submit.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}৳{form.amount} দান করুন
        </Button>
      </Card>
    </MorePageShell>
  );
}
