import { useState } from 'react';
import MorePageShell from './MorePageShell';
import { useEngagementSettings, useMyReferralCode, useMyReferrals } from '@/hooks/useEngagement';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Copy, Share2, Gift, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { getCustomerAccount } from '@/lib/customerAccount';

export default function InviteFriends() {
  const { data: s } = useEngagementSettings();
  const acc = getCustomerAccount();
  const [phone, setPhone] = useState(acc?.phone || '');
  const [submitted, setSubmitted] = useState(!!acc?.phone);

  const { data: code } = useMyReferralCode(submitted ? phone : null);
  const { data: refs } = useMyReferrals(submitted ? phone : null);

  if (!submitted) {
    const clean = phone.replace(/[^0-9]/g, '');
    const valid = clean.length >= 11;
    const next = () => {
      if (!valid) { toast.error('সঠিক ১১ ডিজিট ফোন নাম্বার দিন'); return; }
      setPhone(clean);
      setSubmitted(true);
    };
    return (
      <MorePageShell title="বন্ধু আমন্ত্রণ">
        <Card className="p-4 space-y-3">
          <p className="text-sm">আপনার ফোন নাম্বার দিন - আপনার ইউনিক referral code পাবেন।</p>
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') next(); }}
            placeholder="01XXXXXXXXX"
            inputMode="tel"
            maxLength={14}
          />
          <Button onClick={next} disabled={!valid} className="w-full">পরবর্তী</Button>
          {phone && !valid && <p className="text-xs text-red-600">কমপক্ষে ১১ ডিজিট হতে হবে</p>}
        </Card>
      </MorePageShell>
    );
  }


  const link = `${window.location.origin}/order?ref=${code?.code || ''}`;
  const msg = `🎁 ${s?.referral_label || 'Flavor'}-এ যোগ দিন! আমার referral code: ${code?.code}\nডাউনলোড: ${link}`;

  return (
    <MorePageShell title={s?.referral_label || 'বন্ধু আমন্ত্রণ'}>
      <Card className="p-5 text-center bg-gradient-to-br from-pink-500 to-rose-600 text-white">
        <Gift className="w-12 h-12 mx-auto mb-2" />
        <p className="text-sm opacity-90">বন্ধু অর্ডার করলে আপনি পাবেন</p>
        <p className="text-3xl font-bold">৳{s?.referral_referrer_bonus || 100}</p>
        <p className="text-xs opacity-80 mt-1">বন্ধু পাবে ৳{s?.referral_referee_bonus || 50} ছাড়</p>
      </Card>

      <Card className="p-4 mt-3 space-y-3">
        <p className="text-xs text-muted-foreground">আপনার Referral Code</p>
        {!code ? <Loader2 className="w-5 h-5 animate-spin" /> : (
          <div className="flex gap-2">
            <div className="flex-1 bg-gray-100 rounded-lg p-3 text-center font-mono font-bold text-xl tracking-wider">{code.code}</div>
            <Button variant="outline" size="icon" onClick={() => { navigator.clipboard.writeText(code.code); toast.success('Code কপি হয়েছে'); }}><Copy className="w-4 h-4" /></Button>
          </div>
        )}
        <Button onClick={() => { if (navigator.share) navigator.share({ text: msg }); else { navigator.clipboard.writeText(msg); toast.success('Message কপি হয়েছে'); } }} className="w-full">
          <Share2 className="w-4 h-4 mr-2" />শেয়ার করুন
        </Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">
          <Button variant="outline" className="w-full">WhatsApp-এ পাঠান</Button>
        </a>
      </Card>

      <Card className="p-4 mt-3">
        <p className="text-sm font-bold">আপনার রেফারেল ({refs?.length || 0})</p>
        {(refs || []).length === 0 ? (
          <p className="text-xs text-muted-foreground mt-2">এখনো কেউ join করেনি</p>
        ) : (
          <div className="space-y-2 mt-2">
            {refs!.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between text-xs border-b pb-1">
                <span className="font-mono">{r.referee_phone}</span>
                <span className={r.status === 'converted' ? 'text-green-600 font-bold' : 'text-muted-foreground'}>{r.status}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </MorePageShell>
  );
}
