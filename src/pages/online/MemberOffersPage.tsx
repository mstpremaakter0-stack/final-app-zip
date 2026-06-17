import { useNavigate } from 'react-router-dom';
import MorePageShell from './MorePageShell';
import { useEngagementSettings, useMemberOffersPublic } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Star, Loader2, Ticket } from 'lucide-react';
import { claimCoupon, setActiveCoupon, isCouponUsed, CouponError } from '@/lib/customerCoupons';
import { toast } from 'sonner';

export default function MemberOffersPage() {
  const { data: s } = useEngagementSettings();
  const { data: offers, isLoading } = useMemberOffersPublic();
  const nav = useNavigate();

  const useOffer = (o: any) => {
    const code = `MEM${String(o.id).slice(0, 6).toUpperCase()}`;
    if (isCouponUsed(code)) {
      toast.error('এই অফার আগেই ব্যবহার করেছেন');
      return;
    }
    try {
      const c = claimCoupon(0, Number(o.min_order || 0), {
        code,
        type: 'percent',
        pct: Number(o.discount_percent || 0),
        title: o.title,
      });
      setActiveCoupon(c);
      toast.success(`✓ "${o.title}" আপনার কুপনে যোগ হয়েছে — চেকআউটে অটো-প্রয়োগ হবে`);
      setTimeout(() => nav('/order'), 600);
    } catch (e: any) {
      if (e instanceof CouponError) toast.error(e.message);
      else toast.error('যোগ করা যায়নি');
    }
  };

  return (
    <MorePageShell title={s?.member_offers_label || 'মেম্বার অফার'}>
      <Card className="p-5 bg-gradient-to-br from-yellow-400 to-orange-500 text-white text-center mb-3">
        <Star className="w-12 h-12 mx-auto mb-2 fill-white" />
        <p className="text-sm">{s?.member_offers_description}</p>
        <p className="text-xs opacity-90 mt-1">যেকোনো অফার নিতে "ব্যবহার করুন"-এ চাপ দিন</p>
      </Card>

      {isLoading && <Loader2 className="w-6 h-6 animate-spin mx-auto" />}
      {offers?.length === 0 && <p className="text-center text-sm text-muted-foreground p-6">এখন কোন অফার নেই</p>}

      <div className="space-y-3">
        {offers?.map((o: any) => {
          const code = `MEM${String(o.id).slice(0, 6).toUpperCase()}`;
          const used = isCouponUsed(code);
          return (
            <Card key={o.id} className="overflow-hidden">
              {o.image_url && <img src={o.image_url} alt={o.title} className="w-full h-32 object-cover" loading="lazy" decoding="async" />}
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold">{o.title}</h3>
                  <span className="bg-primary text-white px-2 py-1 rounded text-xs font-bold shrink-0">{o.discount_percent}% OFF</span>
                </div>
                {o.description && <p className="text-xs text-muted-foreground mt-1">{o.description}</p>}
                {o.min_order > 0 && <p className="text-xs mt-2">সর্বনিম্ন অর্ডার: ৳{o.min_order}</p>}
                {o.valid_until && <p className="text-xs text-orange-600 mt-1">⏰ মেয়াদ: {new Date(o.valid_until).toLocaleDateString('bn-BD')}</p>}
                <Button onClick={() => useOffer(o)} disabled={used} className="w-full mt-3 h-9" size="sm">
                  <Ticket className="w-4 h-4 mr-1" />
                  {used ? '✓ ব্যবহার হয়েছে' : 'ব্যবহার করুন'}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </MorePageShell>
  );
}
