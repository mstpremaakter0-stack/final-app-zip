import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, Plus, Trash2, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useUpsellRules, useUpsellMutations, UpsellRule } from '@/hooks/useUpsellRules';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FeatureGate } from '@/components/FeatureGate';
import { toast } from '@/hooks/use-toast';

interface MenuItem { id: string; name: string; price: number; category: string; }

const blank = { trigger_item_id: '', suggested_item_id: '', discount_percent: 0, special_price: '', is_active: true };

const UpsellRulesInner = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: rules = [] } = useUpsellRules(restaurant?.id);
  const { upsert, remove, toggle } = useUpsellMutations(restaurant?.id);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UpsellRule | null>(null);
  const [form, setForm] = useState<typeof blank>(blank);

  const { data: menu = [] } = useQuery({
    queryKey: ['owner-menu', restaurant?.id],
    enabled: !!restaurant?.id,
    queryFn: async () => {
      const { data } = await supabase.from('menu_items')
        .select('id, name, price, category')
        .eq('restaurant_id', restaurant!.id)
        .order('name');
      return (data || []) as MenuItem[];
    },
  });

  const menuMap = Object.fromEntries(menu.map((m) => [m.id, m]));

  const openNew = () => { setEditing(null); setForm(blank); setOpen(true); };
  const openEdit = (r: UpsellRule) => {
    setEditing(r);
    setForm({
      trigger_item_id: r.trigger_item_id,
      suggested_item_id: r.suggested_item_id,
      discount_percent: Number(r.discount_percent),
      special_price: r.special_price?.toString() ?? '',
      is_active: r.is_active,
    });
    setOpen(true);
  };

  const save = async () => {
    if (!form.trigger_item_id || !form.suggested_item_id) {
      toast({ title: t('ownerUpsell.needTrigSugg'), variant: 'destructive' });
      return;
    }
    if (form.trigger_item_id === form.suggested_item_id) {
      toast({ title: t('ownerUpsell.noSameItem'), variant: 'destructive' });
      return;
    }
    try {
      await upsert.mutateAsync({
        id: editing?.id,
        trigger_item_id: form.trigger_item_id,
        suggested_item_id: form.suggested_item_id,
        discount_percent: Number(form.discount_percent) || 0,
        special_price: form.special_price ? Number(form.special_price) : null,
        is_active: form.is_active,
      });
      toast({ title: editing ? t('ownerUpsell.ruleUpdated') : t('ownerUpsell.ruleAdded') });
      setOpen(false);
    } catch (e: any) {
      toast({ title: t('ownerUpsell.errorTitle'), description: e.message, variant: 'destructive' });
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-primary" /> {t('ownerUpsell.title')}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t('ownerUpsell.subtitle')}
          </p>
        </div>
        <Button onClick={openNew} disabled={menu.length < 2} className="rounded-xl">
          <Plus className="w-4 h-4 mr-1" /> {t('ownerUpsell.addRule')}
        </Button>
      </div>

      {menu.length < 2 && (
        <Card className="p-4 bg-muted/30 text-sm text-muted-foreground">
          {t('ownerUpsell.needTwoItems')}
        </Card>
      )}

      {rules.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">
          {t('ownerUpsell.emptyText', { btn: t('ownerUpsell.addRuleWord') })}
        </Card>
      ) : (
        <div className="grid gap-3">
          {rules.map((r) => {
            const trig = menuMap[r.trigger_item_id];
            const sugg = menuMap[r.suggested_item_id];
            return (
              <Card key={r.id} className="p-4 flex items-center gap-3 flex-wrap">
                <div className="flex-1 min-w-[220px]">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-bold">{trig?.name ?? t('ownerUpsell.deleted')}</span>
                    <span className="text-muted-foreground">→</span>
                    <span className="font-bold text-primary">{sugg?.name ?? t('ownerUpsell.deleted')}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {r.special_price != null
                      ? t('ownerUpsell.specialPriceText', { price: Number(r.special_price).toFixed(2) })
                      : r.discount_percent > 0
                      ? t('ownerUpsell.discountText', { percent: r.discount_percent })
                      : t('ownerUpsell.noDiscount')}
                  </p>
                </div>
                <Switch
                  checked={r.is_active}
                  onCheckedChange={(v) => toggle.mutate({ id: r.id, is_active: v })}
                />
                <Button size="icon" variant="ghost" onClick={() => openEdit(r)}>
                  <Pencil className="w-4 h-4" />
                </Button>
                <Button size="icon" variant="ghost" onClick={() => {
                  if (confirm(t('ownerUpsell.deleteConfirm'))) remove.mutate(r.id);
                }}>
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? t('ownerUpsell.editTitle') : t('ownerUpsell.newTitle')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t('ownerUpsell.triggerLabel')}</Label>
              <Select value={form.trigger_item_id} onValueChange={(v) => setForm({ ...form, trigger_item_id: v })}>
                <SelectTrigger><SelectValue placeholder={t('ownerUpsell.selectItem')} /></SelectTrigger>
                <SelectContent>
                  {menu.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t('ownerUpsell.suggestLabel')}</Label>
              <Select value={form.suggested_item_id} onValueChange={(v) => setForm({ ...form, suggested_item_id: v })}>
                <SelectTrigger><SelectValue placeholder={t('ownerUpsell.selectItem')} /></SelectTrigger>
                <SelectContent>
                  {menu.filter((m) => m.id !== form.trigger_item_id).map((m) => (
                    <SelectItem key={m.id} value={m.id}>{m.name} — ৳{Number(m.price).toFixed(2)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t('ownerUpsell.discountPct')}</Label>
                <Input type="number" min={0} max={100} value={form.discount_percent}
                  onChange={(e) => setForm({ ...form, discount_percent: Number(e.target.value) })} />
              </div>
              <div>
                <Label>{t('ownerUpsell.orSpecialPrice')}</Label>
                <Input type="number" min={0} step="0.01" placeholder={t('ownerUpsell.optional')}
                  value={form.special_price}
                  onChange={(e) => setForm({ ...form, special_price: e.target.value })} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{t('ownerUpsell.specialOverridesNote')}</p>
            <div className="flex items-center gap-2">
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} />
              <Label>{t('ownerUpsell.active')}</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t('ownerUpsell.cancel')}</Button>
            <Button onClick={save} disabled={upsert.isPending}>{editing ? t('ownerUpsell.update') : t('ownerUpsell.create')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export { UpsellRulesInner };
const UpsellRules = () => {
  const { t } = useTranslation();
  return (
    <FeatureGate feature="upsell" blockEntirePage title={t('ownerUpsell.gateTitle')}>
      <UpsellRulesInner />
    </FeatureGate>
  );
};

export default UpsellRules;
