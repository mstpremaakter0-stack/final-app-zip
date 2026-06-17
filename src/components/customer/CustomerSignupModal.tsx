import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { signUpCustomer } from '@/lib/customerAccount';
import { recordReferralSignup } from '@/hooks/useEngagement';
import { Mail, Phone, User, Sparkles } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  referralCode?: string | null;
  title?: string;
  description?: string;
}

export default function CustomerSignupModal({ open, onClose, onSuccess, referralCode, title, description }: Props) {
  const [form, setForm] = useState({ name: '', email: '', phone: '', marketing: true });
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const email = form.email.trim();
    const phone = form.phone.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { toast.error('সঠিক ইমেইল দিন'); return; }
    if (!/^\d{10,14}$/.test(phone.replace(/[\s+-]/g, ''))) { toast.error('সঠিক ফোন নম্বর দিন'); return; }
    setBusy(true);
    try {
      await signUpCustomer({ email, phone, name: form.name, marketing_consent: form.marketing });
      const effectiveReferralCode = referralCode || localStorage.getItem('flavor_referral_code');
      if (effectiveReferralCode) await recordReferralSignup(effectiveReferralCode, phone);
      toast.success('স্বাগতম! অ্যাকাউন্ট তৈরি হয়েছে');
      onSuccess?.();
      onClose();
    } catch (e: any) {
      toast.error(e?.message || 'সাইন-আপ ব্যর্থ');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader>
          <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-yellow-300 to-orange-300 flex items-center justify-center mb-2">
            <Sparkles className="h-6 w-6 text-white" />
          </div>
          <DialogTitle className="text-center text-xl">{title || 'অ্যাকাউন্ট তৈরি করুন'}</DialogTitle>
          <DialogDescription className="text-center text-xs">
            {description || 'অর্ডার দেওয়ার আগে আপনার তথ্য দিন — পরের অর্ডারে দ্রুত হবে এবং বিশেষ অফার পাবেন'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 pt-2">
          <div>
            <Label className="text-xs">নাম</Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input value={form.name} placeholder="আপনার নাম" onChange={(e) => setForm({ ...form, name: e.target.value })} className="pl-9 rounded-xl" />
            </div>
          </div>
          <div>
            <Label className="text-xs">ইমেইল <span className="text-red-500">*</span></Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input type="email" inputMode="email" value={form.email} placeholder="you@example.com" onChange={(e) => setForm({ ...form, email: e.target.value })} className="pl-9 rounded-xl" />
            </div>
          </div>
          <div>
            <Label className="text-xs">ফোন নম্বর <span className="text-red-500">*</span></Label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input type="tel" inputMode="tel" value={form.phone} placeholder="০১৭xxxxxxxx" onChange={(e) => setForm({ ...form, phone: e.target.value })} className="pl-9 rounded-xl" />
            </div>
          </div>

          <label className="flex items-start gap-2 text-[11px] text-muted-foreground bg-muted/40 p-2 rounded-lg">
            <Checkbox checked={form.marketing} onCheckedChange={(v) => setForm({ ...form, marketing: !!v })} className="mt-0.5" />
            <span>WhatsApp/SMS এ অফার ও আপডেট পেতে রাজি (যেকোনো সময় বন্ধ করা যাবে)</span>
          </label>

          <Button onClick={submit} disabled={busy} className="w-full h-11 rounded-full bg-gradient-to-r from-yellow-400 to-orange-400 text-gray-900 font-bold hover:opacity-90">
            {busy ? 'প্রক্রিয়া চলছে…' : 'অ্যাকাউন্ট তৈরি করুন'}
          </Button>

          <p className="text-[10px] text-center text-muted-foreground">
            সাইন-আপ করে আপনি আমাদের শর্তাবলী মেনে নিচ্ছেন
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
