import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Trash2, Sparkles, Copy, Tag } from 'lucide-react';
import { toast } from 'sonner';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';

type CouponForm = {
  title: string;
  code: string;
  discount_type: 'flat' | 'percent';
  discount_value: number;
  min_order_amount: number;
  max_discount_amount: number | null;
  usage_limit: number | null;
  starts_at: string;
  expires_at: string;
  is_active: boolean;
};

const empty: CouponForm = {
  title: '',
  code: '',
  discount_type: 'flat',
  discount_value: 0,
  min_order_amount: 0,
  max_discount_amount: null,
  usage_limit: null,
  starts_at: '',
  expires_at: '',
  is_active: true,
};

// 100+ varieties — generated via combinators
const FLAT_VALUES = [10, 20, 30, 40, 50, 60, 75, 80, 100, 120, 150, 200, 250, 300, 400, 500];
const PERCENT_VALUES = [5, 10, 12, 15, 18, 20, 25, 30, 35, 40, 50, 60, 70];
const MIN_ORDERS = [0, 100, 150, 200, 250, 300, 400, 500, 750, 1000];

type Template = { label: string; emoji: string; tag: string; form: Partial<CouponForm> };

function buildTemplates(): Template[] {
  const t: Template[] = [];

  // Flat off — minimum order combos
  FLAT_VALUES.forEach((v) => {
    MIN_ORDERS.filter((m) => m === 0 || m >= v * 3).slice(0, 3).forEach((m) => {
      t.push({
        label: `৳${v} ছাড়${m ? ` (৳${m}+)` : ''}`,
        emoji: '💸',
        tag: 'flat',
        form: {
          title: `৳${v} অফ${m ? ` ৳${m}+ অর্ডারে` : ''}`,
          code: `FLAT${v}${m ? `M${m}` : ''}`,
          discount_type: 'flat',
          discount_value: v,
          min_order_amount: m,
        },
      });
    });
  });

  // Percent off
  PERCENT_VALUES.forEach((p) => {
    MIN_ORDERS.slice(0, 4).forEach((m) => {
      t.push({
        label: `${p}% ছাড়${m ? ` (৳${m}+)` : ''}`,
        emoji: '🎯',
        tag: 'percent',
        form: {
          title: `${p}% অফ${m ? ` ৳${m}+ এ` : ''}`,
          code: `SAVE${p}${m ? `M${m}` : ''}`,
          discount_type: 'percent',
          discount_value: p,
          min_order_amount: m,
          max_discount_amount: p >= 20 ? 200 : null,
        },
      });
    });
  });

  // Occasion / hype
  const events = [
    { name: 'নববর্ষ', code: 'NOBOBORSHO', v: 100, m: 500 },
    { name: 'ঈদ', code: 'EID', v: 150, m: 600 },
    { name: 'পহেলা ফাল্গুন', code: 'FALGUN', v: 80, m: 400 },
    { name: 'স্বাধীনতা দিবস', code: 'FREEDOM', v: 71, m: 300 },
    { name: 'বিজয় দিবস', code: 'VICTORY16', v: 160, m: 700 },
    { name: 'ভ্যালেন্টাইন', code: 'LOVE14', v: 140, m: 500 },
    { name: 'রমজান ইফতার', code: 'IFTAR', v: 50, m: 300 },
    { name: 'শুক্রবার বিশেষ', code: 'FRIDAY', v: 40, m: 250 },
    { name: 'বৃষ্টির দিন', code: 'RAINY', v: 30, m: 200 },
    { name: 'উইকেন্ড পার্টি', code: 'WEEKEND', v: 60, m: 400 },
  ];
  events.forEach((e) => {
    t.push({
      label: `🎉 ${e.name}`,
      emoji: '🎉',
      tag: 'event',
      form: {
        title: `${e.name} স্পেশাল — ৳${e.v} অফ`,
        code: e.code,
        discount_type: 'flat',
        discount_value: e.v,
        min_order_amount: e.m,
      },
    });
  });

  // Targeted personas
  const personas = [
    { name: 'নতুন গ্রাহক', code: 'WELCOME', v: 100, m: 200 },
    { name: 'প্রথম অর্ডার', code: 'FIRSTORDER', v: 75, m: 150 },
    { name: 'রেফার বোনাস', code: 'REFER50', v: 50, m: 200 },
    { name: 'লয়্যাল গ্রাহক', code: 'LOYAL', v: 120, m: 500 },
    { name: 'স্টুডেন্ট অফার', code: 'STUDENT', v: 40, m: 200 },
    { name: 'বড় পরিবার', code: 'FAMILY', v: 200, m: 1000 },
    { name: 'অফিস লাঞ্চ', code: 'OFFICE', v: 60, m: 400 },
    { name: 'ডিনার ডেট', code: 'DATE', v: 100, m: 600 },
    { name: 'সকালের নাশতা', code: 'BREAKFAST', v: 25, m: 150 },
    { name: 'মধ্যরাত স্ন্যাক', code: 'MIDNIGHT', v: 30, m: 200 },
  ];
  personas.forEach((p) => {
    t.push({
      label: `👤 ${p.name}`,
      emoji: '👤',
      tag: 'persona',
      form: {
        title: `${p.name} — ৳${p.v} ছাড়`,
        code: p.code,
        discount_type: 'flat',
        discount_value: p.v,
        min_order_amount: p.m,
      },
    });
  });

  // BOGO / mega
  const mega = [
    { name: 'ফ্ল্যাশ সেল', code: 'FLASH50', p: 50, m: 300, cap: 250 },
    { name: 'মেগা ডিল', code: 'MEGA40', p: 40, m: 500, cap: 400 },
    { name: 'সুপার সেভার', code: 'SUPER30', p: 30, m: 400, cap: 300 },
    { name: 'ক্লিয়ারেন্স', code: 'CLEAR60', p: 60, m: 250, cap: 200 },
  ];
  mega.forEach((m) => {
    t.push({
      label: `⚡ ${m.name}`,
      emoji: '⚡',
      tag: 'mega',
      form: {
        title: `${m.name} ${m.p}% off (max ৳${m.cap})`,
        code: m.code,
        discount_type: 'percent',
        discount_value: m.p,
        min_order_amount: m.m,
        max_discount_amount: m.cap,
      },
    });
  });

  return t;
}

const TEMPLATES = buildTemplates();

export default function AdminCoupons() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [form, setForm] = useState<CouponForm>(empty);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'flat' | 'percent' | 'event' | 'persona' | 'mega'>('all');
  const [saving, setSaving] = useState(false);

  const refresh = async () => {
    const { data } = await supabase
      .from('online_coupons')
      .select('id, restaurant_id, created_by_admin, title, code, discount_type, discount_value, min_order_amount, max_discount_amount, usage_limit, used_count, starts_at, expires_at, is_active, created_at, updated_at, new_users_only, applicable_menu_item_ids, applicable_categories, stackable_with_cashback, description, per_user_limit')
      .eq('created_by_admin', true)
      .order('created_at', { ascending: false });
    setCoupons(data || []);
  };

  useEffect(() => { refresh(); }, []);

  const create = async () => {
    if (!form.title) return toast.error('টাইটেল দিন');
    if (!form.discount_value || form.discount_value <= 0) return toast.error('ডিসকাউন্ট মান দিন');
    setSaving(true);
    const { error } = await supabase.from('online_coupons').insert({
      restaurant_id: null,
      created_by_admin: true,
      title: form.title,
      code: form.code || null,
      discount_type: form.discount_type,
      discount_value: form.discount_value,
      min_order_amount: form.min_order_amount,
      max_discount_amount: form.max_discount_amount,
      usage_limit: form.usage_limit,
      starts_at: form.starts_at || null,
      expires_at: form.expires_at || null,
      is_active: form.is_active,
    });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success('কুপন তৈরি হয়েছে');
    setForm(empty);
    refresh();
  };

  const applyTemplate = (tpl: Template) => {
    setForm({ ...empty, ...tpl.form } as CouponForm);
    toast.success(`টেমপ্লেট লোড হয়েছে: ${tpl.label}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const quickInsertTemplate = async (tpl: Template) => {
    const payload = { ...empty, ...tpl.form } as CouponForm;
    const { error } = await supabase.from('online_coupons').insert({
      restaurant_id: null,
      created_by_admin: true,
      title: payload.title,
      code: payload.code || null,
      discount_type: payload.discount_type,
      discount_value: payload.discount_value,
      min_order_amount: payload.min_order_amount,
      max_discount_amount: payload.max_discount_amount,
      is_active: true,
    });
    if (error) return toast.error(error.message);
    toast.success(`✅ ${tpl.label} যোগ হয়েছে`);
    refresh();
  };

  const toggleActive = async (c: any) => {
    await supabase.from('online_coupons').update({ is_active: !c.is_active }).eq('id', c.id);
    refresh();
  };
  const del = async (c: any) => {
    if (!confirm('কুপন ডিলিট করবেন?')) return;
    await supabase.from('online_coupons').delete().eq('id', c.id);
    refresh();
  };

  const filteredTemplates = useMemo(() => {
    return TEMPLATES.filter((t) => {
      if (filter !== 'all' && t.tag !== filter) return false;
      if (search && !`${t.label} ${t.form.code}`.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [filter, search]);

  return (
    <div className="container mx-auto p-4 space-y-4 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold">🎟️ Admin Coupons</h1>
        <p className="text-sm text-muted-foreground">
          {TEMPLATES.length}+ রকমের প্রি-বিল্ট কুপন টেমপ্লেট। এক ক্লিকে যোগ করুন বা কাস্টম বানান।
        </p>
      </div>

      <Tabs defaultValue="templates">
        <TabsList className="grid grid-cols-3 w-full">
          <TabsTrigger value="templates">⚡ টেমপ্লেট ({TEMPLATES.length})</TabsTrigger>
          <TabsTrigger value="custom">✏️ কাস্টম তৈরি</TabsTrigger>
          <TabsTrigger value="list">📋 সব কুপন ({coupons.length})</TabsTrigger>
        </TabsList>

        {/* TEMPLATES */}
        <TabsContent value="templates" className="space-y-3">
          <Card>
            <CardContent className="p-3 space-y-3">
              <Input
                placeholder="🔍 টেমপ্লেট খুঁজুন (নাম বা কোড)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="flex gap-2 flex-wrap">
                {(['all', 'flat', 'percent', 'event', 'persona', 'mega'] as const).map((f) => (
                  <Button
                    key={f}
                    size="sm"
                    variant={filter === f ? 'default' : 'outline'}
                    onClick={() => setFilter(f)}
                  >
                    {f === 'all' ? 'সব' : f === 'flat' ? '💸 ফ্ল্যাট' : f === 'percent' ? '🎯 পার্সেন্ট' : f === 'event' ? '🎉 ইভেন্ট' : f === 'persona' ? '👤 পারসোনা' : '⚡ মেগা'}
                  </Button>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">{filteredTemplates.length} টেমপ্লেট</p>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredTemplates.map((tpl, i) => (
              <Card key={i} className="hover:border-primary transition-colors">
                <CardContent className="p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">{tpl.label}</p>
                      <p className="text-[11px] text-muted-foreground truncate">
                        {tpl.form.code} · {tpl.form.discount_type === 'percent' ? `${tpl.form.discount_value}%` : `৳${tpl.form.discount_value}`}
                        {tpl.form.min_order_amount ? ` · min ৳${tpl.form.min_order_amount}` : ''}
                      </p>
                    </div>
                    <Badge variant="secondary" className="text-[10px]">{tpl.tag}</Badge>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" className="flex-1 h-8 text-xs" onClick={() => quickInsertTemplate(tpl)}>
                      <Sparkles className="w-3 h-3 mr-1" /> Add
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => applyTemplate(tpl)}>
                      <Copy className="w-3 h-3 mr-1" /> Edit
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* CUSTOM CREATE */}
        <TabsContent value="custom">
          <Card>
            <CardHeader><CardTitle className="text-base">কাস্টম কুপন তৈরি</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div><Label>টাইটেল *</Label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="৳50 অফ" /></div>
                <div><Label>কোড (ঐচ্ছিক)</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="SAVE50" /></div>
                <div>
                  <Label>ধরন</Label>
                  <select className="w-full border rounded h-10 px-2 bg-background" value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value as any })}>
                    <option value="flat">ফ্ল্যাট (৳)</option>
                    <option value="percent">পার্সেন্ট (%)</option>
                  </select>
                </div>
                <div><Label>ডিসকাউন্ট মান *</Label><Input type="number" value={form.discount_value || ''} onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) })} /></div>
                <div><Label>সর্বনিম্ন অর্ডার (৳)</Label><Input type="number" value={form.min_order_amount || ''} onChange={(e) => setForm({ ...form, min_order_amount: Number(e.target.value) })} /></div>
                <div><Label>সর্বোচ্চ ডিসকাউন্ট (৳)</Label><Input type="number" value={form.max_discount_amount ?? ''} onChange={(e) => setForm({ ...form, max_discount_amount: e.target.value ? Number(e.target.value) : null })} placeholder="পার্সেন্টে cap" /></div>
                <div><Label>ব্যবহার সীমা</Label><Input type="number" value={form.usage_limit ?? ''} onChange={(e) => setForm({ ...form, usage_limit: e.target.value ? Number(e.target.value) : null })} placeholder="যেমন 100" /></div>
                <div><Label>শুরু</Label><Input type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} /></div>
                <div><Label>মেয়াদ শেষ</Label><Input type="datetime-local" value={form.expires_at} onChange={(e) => setForm({ ...form, expires_at: e.target.value })} /></div>
                <div className="flex items-center gap-2 pt-6">
                  <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
                  <Label>সক্রিয়</Label>
                </div>
              </div>
              <div className="flex gap-2">
                <Button onClick={create} disabled={saving} className="flex-1">{saving ? 'সেভ হচ্ছে...' : '➕ কুপন তৈরি'}</Button>
                <Button variant="outline" onClick={() => setForm(empty)}>রিসেট</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* LIST */}
        <TabsContent value="list">
          <Card>
            <CardContent className="p-3 space-y-2">
              {coupons.length === 0 && (
                <AdminEmptyState
                  icon={Tag}
                  title="কোনো Coupon নেই"
                  description="Templates বা Custom tab থেকে coupon তৈরি করুন। তৈরি হলে এখানে list দেখা যাবে।"
                  colorClass="text-emerald-600"
                  bgClass="bg-emerald-500/10"
                />
              )}
              {coupons.map((c) => (
                <div key={c.id} className="flex items-center justify-between p-3 border rounded">
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">{c.title} {c.code && <span className="text-xs text-muted-foreground">({c.code})</span>}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.discount_type === 'percent' ? `${c.discount_value}%` : `৳${c.discount_value}`} off · min ৳{c.min_order_amount}
                      {c.max_discount_amount ? ` · cap ৳${c.max_discount_amount}` : ''}
                      {c.usage_limit ? ` · limit ${c.usage_limit}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={c.is_active} onCheckedChange={() => toggleActive(c)} />
                    <Button size="sm" variant="ghost" onClick={() => del(c)}><Trash2 className="w-4 h-4" /></Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
