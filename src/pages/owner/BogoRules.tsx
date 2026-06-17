import { useState } from 'react';
import { Plus, Trash2, Gift, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useBogoRules, useSaveBogoRule, useDeleteBogoRule, BogoRule } from '@/hooks/useBogoRules';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

const useMenuItemsList = (restaurantId?: string) =>
  useQuery({
    queryKey: ['menu-items-list', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase.from('menu_items')
        .select('id,name,price,image').eq('restaurant_id', restaurantId!).order('name');
      if (error) throw error;
      return data || [];
    },
  });

const BogoRules = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: rules = [], isLoading } = useBogoRules(restaurant?.id);
  const { data: items = [] } = useMenuItemsList(restaurant?.id);
  const save = useSaveBogoRule(restaurant?.id);
  const del = useDeleteBogoRule(restaurant?.id);

  const [editing, setEditing] = useState<Partial<BogoRule> | null>(null);

  const handleSave = async () => {
    if (!editing || !restaurant) return;
    if (!editing.trigger_item_id || !editing.free_item_id) {
      toast({ title: t('ownerBogo.needBoth'), variant: 'destructive' });
      return;
    }
    try {
      await save.mutateAsync({ ...editing, restaurant_id: restaurant.id } as any);
      toast({ title: t('ownerBogo.saved') });
      setEditing(null);
    } catch (e: any) {
      toast({ title: t('ownerBogo.failed'), description: e.message, variant: 'destructive' });
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2"><Gift className="w-5 h-5 text-primary" /> {t('ownerBogo.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('ownerBogo.subtitle')}</p>
        </div>
        <Button onClick={() => setEditing({ trigger_quantity: 1, discount_percent: 100, is_active: true })} className="gap-2">
          <Plus className="w-4 h-4" /> {t('ownerBogo.newRule')}
        </Button>
      </div>

      {isLoading ? (
        <Card className="p-8 text-center"><Loader2 className="w-6 h-6 mx-auto animate-spin text-muted-foreground" /></Card>
      ) : rules.length === 0 ? (
        <Card className="p-8 text-center">
          <Gift className="w-12 h-12 mx-auto text-muted-foreground/40" />
          <p className="font-semibold mt-3">{t('ownerBogo.emptyTitle')}</p>
          <p className="text-sm text-muted-foreground mt-1">{t('ownerBogo.emptySub')}</p>
        </Card>
      ) : (
        <div className="grid gap-3">
          {rules.map((r) => (
            <Card key={r.id} className="p-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="text-center">
                    <p className="text-[10px] text-muted-foreground uppercase">{t('ownerBogo.buyLabel')}</p>
                    <p className="font-bold text-sm">{r.trigger_quantity}x {r.trigger_item?.name || t('ownerBogo.qMissing')}</p>
                  </div>
                  <span className="text-2xl">→</span>
                  <div className="text-center">
                    <p className="text-[10px] text-muted-foreground uppercase">{t('ownerBogo.getLabel')}</p>
                    <p className="font-bold text-sm">{r.free_item?.name || t('ownerBogo.qMissing')}</p>
                    <p className="text-xs text-primary font-bold">
                      {r.discount_percent >= 100 ? t('ownerBogo.free') : `${r.discount_percent}% off`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={r.is_active} onCheckedChange={async (v) => {
                    await save.mutateAsync({ ...r, is_active: v } as any);
                  }} />
                  <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>{t('ownerBogo.edit')}</Button>
                  <Button size="sm" variant="ghost" onClick={async () => {
                    if (confirm(t('ownerBogo.deleteConfirm'))) { await del.mutateAsync(r.id); toast({ title: t('ownerBogo.deleted') }); }
                  }}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editing?.id ? t('ownerBogo.editTitle') : t('ownerBogo.newTitle')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t('ownerBogo.triggerItem')}</Label>
              <Select value={editing?.trigger_item_id || ''} onValueChange={(v) => setEditing(p => ({ ...p!, trigger_item_id: v }))}>
                <SelectTrigger><SelectValue placeholder={t('ownerBogo.selectItem')} /></SelectTrigger>
                <SelectContent>{items.map((i: any) => <SelectItem key={i.id} value={i.id}>{i.name} · ৳{i.price}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t('ownerBogo.howMany')}</Label>
              <Input type="number" min={1} value={editing?.trigger_quantity || 1} onChange={(e) => setEditing(p => ({ ...p!, trigger_quantity: parseInt(e.target.value) || 1 }))} />
            </div>
            <div>
              <Label>{t('ownerBogo.freeItem')}</Label>
              <Select value={editing?.free_item_id || ''} onValueChange={(v) => setEditing(p => ({ ...p!, free_item_id: v }))}>
                <SelectTrigger><SelectValue placeholder={t('ownerBogo.selectItem')} /></SelectTrigger>
                <SelectContent>{items.map((i: any) => <SelectItem key={i.id} value={i.id}>{i.name} · ৳{i.price}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t('ownerBogo.discountPct')}</Label>
              <Input type="number" min={1} max={100} value={editing?.discount_percent || 100} onChange={(e) => setEditing(p => ({ ...p!, discount_percent: parseFloat(e.target.value) || 100 }))} />
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={editing?.is_active ?? true} onCheckedChange={(v) => setEditing(p => ({ ...p!, is_active: v }))} />
              <Label>{t('ownerBogo.active')}</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>{t('ownerBogo.cancel')}</Button>
            <Button onClick={handleSave} disabled={save.isPending}>
              {save.isPending && <Loader2 className="w-4 h-4 mr-1 animate-spin" />} {t('ownerBogo.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BogoRules;
