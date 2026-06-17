import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Loader2, Tag, X, Check } from 'lucide-react';
import { toast } from 'sonner';

export type ValidatedCoupon = {
  coupon_id: string;
  code: string;
  title: string;
  discount_type: 'percent' | 'flat';
  discount_value: number;
  discount_amount: number;
  stackable_with_cashback: boolean;
  restaurant_id: string | null;
};

interface Props {
  restaurantId: string;
  customerPhone?: string | null;
  subtotal: number;
  menuItemIds?: string[];
  value: ValidatedCoupon | null;
  onChange: (v: ValidatedCoupon | null) => void;
}

export default function OnlineCouponField({
  restaurantId, customerPhone, subtotal, menuItemIds = [], value, onChange,
}: Props) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  const apply = async () => {
    if (!code.trim()) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('validate_online_coupon', {
        _code: code.trim(),
        _restaurant_id: restaurantId,
        _customer_phone: customerPhone || null,
        _subtotal: subtotal,
        _menu_item_ids: menuItemIds,
      });
      if (error) throw error;
      const r: any = data;
      if (r?.success) {
        onChange(r as ValidatedCoupon);
        toast.success(`✓ ৳${r.discount_amount} ছাড় প্রয়োগ হয়েছে`);
        setCode('');
      } else {
        toast.error(r?.message || 'কুপন invalid');
      }
    } catch (e: any) {
      toast.error(e.message || 'কুপন check ব্যর্থ');
    } finally {
      setLoading(false);
    }
  };

  if (value) {
    return (
      <Card className="p-3 bg-green-50 border-green-200">
        <div className="flex items-center gap-2">
          <Check className="w-4 h-4 text-green-700" />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold">{value.title}</div>
            <div className="text-xs text-green-700">
              কোড: <b>{value.code}</b> · ৳{value.discount_amount} ছাড়
            </div>
          </div>
          <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
            <X className="w-4 h-4" />
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-3">
      <div className="flex items-center gap-2 mb-2">
        <Tag className="w-4 h-4 text-primary" />
        <span className="text-sm font-semibold">প্রোমো কোড</span>
      </div>
      <div className="flex gap-2">
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="কোড লিখুন"
          className="uppercase"
          onKeyDown={(e) => e.key === 'Enter' && apply()}
          disabled={loading}
        />
        <Button onClick={apply} disabled={loading || !code.trim()}>
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'প্রয়োগ'}
        </Button>
      </div>
    </Card>
  );
}
