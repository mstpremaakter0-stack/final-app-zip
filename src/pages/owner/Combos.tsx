import { useState } from 'react';
import { Plus, Trash2, Package, Loader2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useCombos, useSaveCombo, useDeleteCombo, Combo, ComboItem } from '@/hooks/useCombos';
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

type EditCombo = Partial<Combo> & { combo_items: ComboItem[] };

const Combos = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: combos = [], isLoading } = useCombos(restaurant?.id);
  const { data: items = [] } = useMenuItemsList(restaurant?.id);
  const save = useSaveCombo(restaurant?.id);
  const del = useDeleteCombo(restaurant?.id);

  const [editing, setEditing] = useState<EditCombo | null>(null);

  const handleSave = async () => {
    if (!editing || !restaurant) return;
    if (!editing.name || !editing.special_price || editing.combo_items.length < 2) {
      toast({ title: t('ownerCombos.needFields'), variant: 'destructive' }); return;
    }
    try {
      await save.mutateAsync({ ...editing, restaurant_id: restaurant.id } as any);
      toast({ title: t('ownerCombos.saved') }); setEditing(null);
    } catch (e: any) {
      toast({ title: t('ownerCombos.failed'), description: e.message, variant: 'destructive' });
    }
  };

  const addItemToCombo = (menu_item_id: string) => {
    if (!editing || !menu_item_id) return;
    if (editing.combo_items.some(i => i.menu_item_id === menu_item_id)) return;
    setEditing({ ...editing, combo_items: [...editing.combo_items, { menu_item_id, quantity: 1 }] });
  };

  const originalSum = (c: Combo) =>
    (c.combo_items || []).reduce((s, i) => s + (Number(i.menu_item?.price) || 0) * i.quantity, 0);

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2"><Package className="w-5 h-5 text-primary" /> {t('ownerCombos.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('ownerCombos.subtitle')}</p>
        </div>
        <Button onClick={() => setEditing({ name: '', special_price: 0, is_active: true, combo_items: [] })} className="gap-2">
          <Plus className="w-4 h-4" /> {t('ownerCombos.newCombo')}
        </Button>
      </div>

      {isLoading ? (
        <Card className="p-8 text-center"><Loader2 className="w-6 h-6 mx-auto animate-spin text-muted-foreground" /></Card>
      ) : combos.length === 0 ? (
        <Card className="p-8 text-center">
          <Package className="w-12 h-12 mx-auto text-muted-foreground/40" />
          <p className="font-semibold mt-3">{t('ownerCombos.emptyTitle')}</p>
          <p className="text-sm text-muted-foreground mt-1">{t('ownerCombos.emptySub')}</p>
        </Card>
      ) : (
        <div className="grid gap-3">
          {combos.map((c) => {
            const orig = originalSum(c);
            const saved = orig - Number(c.special_price);
            return (
              <Card key={c.id} className="p-4">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold">{c.name}</h3>
                      <Badge variant="outline">৳{Number(c.special_price).toFixed(0)}</Badge>
                      {saved > 0 && <Badge className="bg-green-600">{t('ownerCombos.save')} ৳{saved.toFixed(0)}</Badge>}
                    </div>
                    {c.description && <p className="text-xs text-muted-foreground mt-1">{c.description}</p>}
                    <div className="flex flex-wrap gap-1 mt-2">
                      {(c.combo_items || []).map((i) => (
                        <Badge key={i.id} variant="secondary" className="text-xs">
                          {i.quantity}x {i.menu_item?.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch checked={c.is_active} onCheckedChange={async (v) => {
                      await save.mutateAsync({ ...c, is_active: v, combo_items: c.combo_items || [] } as any);
                    }} />
                    <Button size="sm" variant="ghost" onClick={() => setEditing({ ...c, combo_items: c.combo_items || [] })}>{t('ownerCombos.edit')}</Button>
                    <Button size="sm" variant="ghost" onClick={async () => {
                      if (confirm(t('ownerCombos.deleteConfirm'))) { await del.mutateAsync(c.id); toast({ title: t('ownerCombos.deleted') }); }
                    }}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? t('ownerCombos.editTitle') : t('ownerCombos.newTitle')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>{t('ownerCombos.comboName')}</Label>
              <Input value={editing?.name || ''} onChange={(e) => setEditing(p => ({ ...p!, name: e.target.value }))} placeholder={t('ownerCombos.namePlaceholder')} /></div>
            <div><Label>{t('ownerCombos.description')}</Label>
              <Textarea rows={2} value={editing?.description || ''} onChange={(e) => setEditing(p => ({ ...p!, description: e.target.value }))} /></div>
            <div><Label>{t('ownerCombos.specialPrice')}</Label>
              <Input type="number" min={1} value={editing?.special_price || ''}
                onChange={(e) => setEditing(p => ({ ...p!, special_price: parseFloat(e.target.value) || 0 }))} /></div>

            <div>
              <Label>{t('ownerCombos.itemsLabel')}</Label>
              <Select value="" onValueChange={(v) => addItemToCombo(v)}>
                <SelectTrigger><SelectValue placeholder={t('ownerCombos.addItemPh')} /></SelectTrigger>
                <SelectContent>
                  {items.filter((i: any) => !editing?.combo_items.some(c => c.menu_item_id === i.id))
                    .map((i: any) => <SelectItem key={i.id} value={i.id}>{i.name} · ৳{i.price}</SelectItem>)}
                </SelectContent>
              </Select>
              <div className="mt-2 space-y-2">
                {editing?.combo_items.map((ci, idx) => {
                  const item = items.find((x: any) => x.id === ci.menu_item_id);
                  return (
                    <div key={ci.menu_item_id} className="flex items-center gap-2 bg-muted/40 rounded p-2">
                      <span className="flex-1 text-sm">{item?.name || 'Item'} · ৳{item?.price}</span>
                      <Input type="number" min={1} value={ci.quantity} className="w-16 h-8"
                        onChange={(e) => {
                          const next = [...editing.combo_items];
                          next[idx] = { ...ci, quantity: parseInt(e.target.value) || 1 };
                          setEditing({ ...editing, combo_items: next });
                        }} />
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => {
                        setEditing({ ...editing, combo_items: editing.combo_items.filter((_, i) => i !== idx) });
                      }}><X className="w-4 h-4" /></Button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Switch checked={editing?.is_active ?? true} onCheckedChange={(v) => setEditing(p => ({ ...p!, is_active: v }))} />
              <Label>{t('ownerCombos.active')}</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>{t('ownerCombos.cancel')}</Button>
            <Button onClick={handleSave} disabled={save.isPending}>
              {save.isPending && <Loader2 className="w-4 h-4 mr-1 animate-spin" />} {t('ownerCombos.saveBtn')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Combos;
