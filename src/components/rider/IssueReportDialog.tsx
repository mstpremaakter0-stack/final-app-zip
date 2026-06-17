import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const CATEGORIES = [
  { v: 'customer_unreachable', l: '📞 কাস্টমার পাচ্ছি না' },
  { v: 'wrong_address', l: '📍 ঠিকানা ভুল' },
  { v: 'food_damaged', l: '🍔 খাবার নষ্ট/ক্ষতিগ্রস্ত' },
  { v: 'payment_refused', l: '💸 কাস্টমার পেমেন্ট দিচ্ছে না' },
  { v: 'accident', l: '🚨 দুর্ঘটনা / জরুরি' },
  { v: 'restaurant_issue', l: '🏪 রেস্তোরাঁ সংক্রান্ত' },
  { v: 'other', l: '❓ অন্যান্য' },
];

interface Props {
  riderId: string;
  orderId?: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export default function IssueReportDialog({ riderId, orderId, open, onOpenChange }: Props) {
  const [category, setCategory] = useState('customer_unreachable');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (description.trim().length < 5) return toast.error('বিস্তারিত লিখুন (কমপক্ষে ৫ অক্ষর)');
    setBusy(true);
    const { error } = await supabase.from('rider_issue_reports').insert({
      rider_id: riderId,
      online_order_id: orderId || null,
      category,
      description: description.trim().slice(0, 1000),
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('✅ Report পাঠানো হয়েছে, admin দেখবে');
    setDescription('');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>🚨 সমস্যা রিপোর্ট</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs">সমস্যার ধরন</Label>
            <div className="grid grid-cols-1 gap-1.5 mt-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c.v}
                  type="button"
                  onClick={() => setCategory(c.v)}
                  className={`text-left text-sm px-3 py-2 rounded-lg border transition ${
                    category === c.v ? 'border-[#D6246E] bg-rose-50 text-[#D6246E] font-semibold' : 'border-zinc-200'
                  }`}
                >
                  {c.l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label className="text-xs">বিস্তারিত</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              maxLength={1000}
              placeholder="কী সমস্যা হয়েছে বিস্তারিত লিখুন..."
            />
            <p className="text-[10px] text-zinc-400 text-right mt-1">{description.length}/1000</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={busy} className="bg-[#D6246E] hover:bg-[#a01854]">
            {busy ? 'পাঠাচ্ছি...' : 'Submit'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
