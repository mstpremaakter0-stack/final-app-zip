import { useEffect, useState } from 'react';
import { useAllSpins } from '@/hooks/useSpinResults';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/hooks/use-toast';
import { maskPhone } from '@/lib/phoneMask';
import { Plus, Pencil, Trash2, Gift } from 'lucide-react';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';

type PrizeTemplate = {
  id: string;
  label: string;
  type: string;
  value: number;
  weight: number;
  is_active: boolean;
  restaurant_id: string | null;
};

const AdminSpins = () => {
  const qc = useQueryClient();
  const { data: pending = [] } = useAllSpins('pending_verify');
  const { data: all = [] } = useAllSpins();

  const { data: prizes = [] } = useQuery({
    queryKey: ['admin-prizes'],
    queryFn: async () => (await supabase.from('prize_templates').select('id, restaurant_id, label, type, value, weight, is_active, created_at').order('created_at').limit(500)).data || [],
    // Phase 1a: 60s polling instead of realtime channel
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
  const { data: blacklist = [] } = useQuery({
    queryKey: ['blacklist'],
    queryFn: async () => (await supabase.from('customer_spin_blacklist').select('phone, reason, blacklisted_by, created_at, expires_at').order('created_at', { ascending: false })).data || [],
  });
  const { data: settings } = useQuery({
    queryKey: ['platform-settings'],
    queryFn: async () => (await supabase.from('platform_settings').select('id, bkash_number, fee_percent, updated_at, gift_card_tagline, app_link, app_name, app_tagline, happy_hour_enabled, happy_hour_start, happy_hour_end, happy_hour_discount_percent, loyalty_enabled, loyalty_earn_percent, loyalty_min_redeem_points, loyalty_max_redeem_percent, fb_pixel_id, ga_measurement_id, gtm_container_id, maintenance_mode, maintenance_message, currency_symbol, currency_code, tax_percent, force_logout_at, min_order_amount, order_cancel_window_minutes, refund_policy_text, terms_text, support_phone, support_email, support_auto_reply_enabled, support_auto_reply_message, online_max_radius_km, online_min_delivery_fee, rider_smart_radius_m, rider_request_timeout_sec, rider_max_concurrent, rider_commission_per_order, max_delivery_radius_km, pricing_first_km, pricing_first_km_flat_fee, pricing_per_km_after, peak_hour_enabled, peak_lunch_start, peak_lunch_end, peak_dinner_start, peak_dinner_end, peak_surge_multiplier, service_multiplier_food, service_multiplier_parcel, service_multiplier_bazar, service_multiplier_medicine, service_multiplier_pickup_drop, peak_rider_bonus, night_surcharge_enabled, night_start_hour, night_end_hour, night_surcharge_multiplier, night_rider_bonus, rain_surcharge_enabled, rain_surcharge_multiplier, rain_rider_bonus, is_raining_now, festival_surge_enabled, festival_surge_multiplier, demand_surge_enabled, rider_broadcast_count, tracking_enabled').eq('id', 1).maybeSingle()).data,
  });

  const [tagline, setTagline] = useState('');
  const currentTagline = tagline || settings?.gift_card_tagline || '';

  const [rejectDialog, setRejectDialog] = useState<{ id: string; phone: string } | null>(null);
  const [rejectDays, setRejectDays] = useState<number>(15);
  const [rejectNote, setRejectNote] = useState('');

  const verify = async (id: string, approve: boolean, blacklistDays: number | null = null, note = '') => {
    const { data, error } = await supabase.rpc('verify_spin_claim', {
      _result_id: id,
      _approve: approve,
      _blacklist_days: blacklistDays,
      _note: note || null,
    });
    if (error) return toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    const res = data as { success?: boolean; error?: string };
    if (!res?.success) return toast({ title: 'Failed', description: res?.error || 'Unknown', variant: 'destructive' });
    toast({ title: approve ? '✅ Approved — order created' : '❌ Rejected' });
    qc.invalidateQueries({ queryKey: ['all-spins'] });
    qc.invalidateQueries({ queryKey: ['blacklist'] });
    qc.invalidateQueries({ queryKey: ['orders'] });
  };

  const submitReject = async () => {
    if (!rejectDialog) return;
    await verify(rejectDialog.id, false, rejectDays > 0 ? rejectDays : null, rejectNote);
    setRejectDialog(null);
    setRejectNote('');
    setRejectDays(15);
  };

  const saveTagline = async () => {
    const { error } = await supabase.from('platform_settings').update({ gift_card_tagline: currentTagline, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) return toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    toast({ title: '✅ Tagline saved' });
    qc.invalidateQueries({ queryKey: ['platform-settings'] });
  };

  const removeFromBlacklist = async (phone: string) => {
    await supabase.from('customer_spin_blacklist').delete().eq('phone', phone);
    qc.invalidateQueries({ queryKey: ['blacklist'] });
    toast({ title: '✅ Removed' });
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl">
      <h2 className="text-2xl font-extrabold mb-6">🎡 Spin Management</h2>

      <Card className="p-4 mb-6">
        <h3 className="font-bold text-sm mb-2">Gift Card Tagline</h3>
        <textarea
          value={currentTagline}
          onChange={(e) => setTagline(e.target.value)}
          placeholder="তোমার পরবর্তী খাবার আরো মজাদার হোক!"
          className="w-full p-2 bg-muted rounded-lg text-sm min-h-[60px]"
        />
        <Button onClick={saveTagline} size="sm" className="mt-2">Save</Button>
      </Card>

      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
          <TabsTrigger value="all">All Spins</TabsTrigger>
          <TabsTrigger value="prizes">Prizes</TabsTrigger>
          <TabsTrigger value="blacklist">Blacklist</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {pending.length === 0 && (
            <AdminEmptyState
              icon={Gift}
              title="কোনো Pending Claim নেই"
              description="Customer রা spin wheel এ prize জিতলে এখানে claim আসবে। Approve বা Reject করতে পারবেন।"
              colorClass="text-pink-600"
              bgClass="bg-pink-500/10"
            />
          )}
          {pending.map((s) => (
            <Card key={s.id} className="p-4">
              <div className="flex flex-wrap gap-4">
                <div className="flex-1 min-w-[200px]">
                  <p className="font-bold">{s.prize_label}</p>
                  <p className="text-xs text-muted-foreground">
                    {(s as { restaurants?: { name?: string } }).restaurants?.name || '—'} · 📱 {maskPhone(s.customer_phone)} · {new Date(s.created_at).toLocaleDateString()}
                  </p>
                  {s.social_post_url && (
                    <a href={s.social_post_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline">View post →</a>
                  )}
                </div>
                {s.social_screenshot_url && (
                  <a href={s.social_screenshot_url} target="_blank" rel="noopener noreferrer">
                    <img src={s.social_screenshot_url} alt="proof" className="w-24 h-24 object-cover rounded-lg border" loading="lazy" decoding="async"/>
                  </a>
                )}
                <div className="flex flex-col gap-2">
                  <Button size="sm" onClick={() => verify(s.id, true)}>Approve</Button>
                  <Button size="sm" variant="destructive" onClick={() => setRejectDialog({ id: s.id, phone: s.customer_phone })}>Reject…</Button>
                </div>
              </div>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="all" className="mt-4">
          <Card className="p-4">
            <div className="space-y-1 text-sm max-h-[600px] overflow-auto">
              {all.map((s) => (
                <div key={s.id} className="flex justify-between gap-3 p-2 border-b border-border">
                  <span className="flex-1 truncate">{s.prize_label} · {(s as { restaurants?: { name?: string } }).restaurants?.name}</span>
                  <span className="text-muted-foreground">{maskPhone(s.customer_phone)}</span>
                  <span className="text-xs font-bold">{s.status}</span>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="prizes" className="mt-4">
          <PrizeTemplatesTab prizes={prizes as PrizeTemplate[]} />
        </TabsContent>

        <TabsContent value="blacklist" className="mt-4">
          <Card className="p-4 space-y-2">
            {blacklist.length === 0 && <p className="text-muted-foreground text-sm text-center py-6">Empty.</p>}
            {blacklist.map((b) => (
              <div key={b.phone} className="flex justify-between items-center p-2 border-b border-border text-sm">
                <span className="font-mono">{maskPhone(b.phone)}</span>
                <span className="text-xs text-muted-foreground flex-1 mx-3">{b.reason}</span>
                <Button size="sm" variant="ghost" onClick={() => removeFromBlacklist(b.phone)}>Remove</Button>
              </div>
            ))}
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!rejectDialog} onOpenChange={(o) => !o && setRejectDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Claim</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Phone: <span className="font-mono">{rejectDialog ? maskPhone(rejectDialog.phone) : ''}</span>
            </p>
            <label className="block text-sm">
              <span className="font-medium">Blacklist duration</span>
              <select
                value={rejectDays}
                onChange={(e) => setRejectDays(parseInt(e.target.value))}
                className="mt-1 w-full px-3 py-2 bg-muted rounded-lg text-sm"
              >
                <option value={0}>No blacklist (just reject)</option>
                <option value={7}>7 din</option>
                <option value={15}>15 din</option>
                <option value={30}>30 din</option>
              </select>
            </label>
            <label className="block text-sm">
              <span className="font-medium">Note (optional)</span>
              <Input value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} placeholder="Fake screenshot, post na kora..." />
            </label>
            <Button onClick={submitReject} variant="destructive" className="w-full">Confirm Reject</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminSpins;

const PRIZE_TYPES = [
  { value: 'discount_pct', label: '% Discount (e.g. 10%)' },
  { value: 'discount_flat', label: 'Fixed Taka Discount (e.g. ৳50)' },
  { value: 'free_item', label: 'Free Drink/Dessert' },
  { value: 'empty', label: 'Better luck (empty slot)' },
];

const emptyForm = { id: '', label: '', type: 'discount_pct', value: 10, weight: 1, is_active: true };

const PrizeTemplatesTab = ({ prizes }: { prizes: PrizeTemplate[] }) => {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);

  const openNew = () => { setForm(emptyForm); setOpen(true); };
  const openEdit = (p: PrizeTemplate) => {
    setForm({ id: p.id, label: p.label, type: p.type, value: p.value, weight: p.weight, is_active: p.is_active });
    setOpen(true);
  };

  const save = async () => {
    if (!form.label.trim()) return toast({ title: 'Label dorkar', variant: 'destructive' });
    const payload = {
      label: form.label.trim(),
      type: form.type,
      value: form.value || 0,
      weight: form.weight || 1,
      is_active: form.is_active,
    };
    const { error } = form.id
      ? await supabase.from('prize_templates').update(payload).eq('id', form.id)
      : await supabase.from('prize_templates').insert(payload);
    if (error) return toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    toast({ title: form.id ? '✅ Updated' : '✅ Added' });
    setOpen(false);
    qc.invalidateQueries({ queryKey: ['admin-prizes'] });
  };

  const remove = async (id: string) => {
    if (!confirm('Delete korben?')) return;
    const { error } = await supabase.from('prize_templates').delete().eq('id', id);
    if (error) return toast({ title: 'Failed', description: error.message, variant: 'destructive' });
    toast({ title: '✅ Deleted' });
    qc.invalidateQueries({ queryKey: ['admin-prizes'] });
  };

  const toggleActive = async (p: PrizeTemplate) => {
    await supabase.from('prize_templates').update({ is_active: !p.is_active }).eq('id', p.id);
    qc.invalidateQueries({ queryKey: ['admin-prizes'] });
  };

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-4">
        <p className="text-xs text-muted-foreground">Global prize templates — wheel e dekhabe ar weight onujayi pick hobe.</p>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" onClick={openNew}><Plus className="w-4 h-4 mr-1" /> Add</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{form.id ? 'Edit Prize' : 'Add New Prize'}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <label className="block text-sm">
                <span className="font-medium">Label</span>
                <Input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="e.g. 10% Off Next Order" />
              </label>
              <label className="block text-sm">
                <span className="font-medium">Type</span>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="mt-1 w-full px-3 py-2 bg-muted rounded-lg text-sm"
                >
                  {PRIZE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm">
                  <span className="font-medium">Value</span>
                  <Input type="number" value={form.value} onChange={(e) => setForm({ ...form, value: parseFloat(e.target.value) || 0 })} />
                  <span className="text-[10px] text-muted-foreground">% / taka / 0 (free item er jonno)</span>
                </label>
                <label className="block text-sm">
                  <span className="font-medium">Weight</span>
                  <Input type="number" min={1} value={form.weight} onChange={(e) => setForm({ ...form, weight: parseInt(e.target.value) || 1 })} />
                  <span className="text-[10px] text-muted-foreground">Beshi weight = beshi probability</span>
                </label>
              </div>
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
                Active
              </label>
              <Button onClick={save} className="w-full">{form.id ? 'Update' : 'Add'}</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="overflow-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted-foreground border-b border-border">
              <th className="py-2">Label</th><th>Type</th><th>Value</th><th>Weight</th><th>Active</th><th></th>
            </tr>
          </thead>
          <tbody>
            {prizes.length === 0 && (
              <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">No prizes yet. Click Add.</td></tr>
            )}
            {prizes.map((p) => (
              <tr key={p.id} className="border-b border-border">
                <td className="py-2 font-medium">{p.label}</td>
                <td className="text-xs">{p.type}</td>
                <td>{p.value}</td>
                <td>{p.weight}</td>
                <td><Switch checked={p.is_active} onCheckedChange={() => toggleActive(p)} /></td>
                <td className="text-right">
                  <Button size="sm" variant="ghost" onClick={() => openEdit(p)}><Pencil className="w-4 h-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(p.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};
