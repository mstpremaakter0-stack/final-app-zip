import { useState } from 'react';
import { Plus, Trash2, Zap, Loader2, Clock, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useFlashSales, useSaveFlashSale, useDeleteFlashSale, FlashSale } from '@/hooks/useFlashSales';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';

const useMenuItemsList = (restaurantId?: string) =>
  useQuery({
    queryKey: ['menu-items-list', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase.from('menu_items')
        .select('id,name,price').eq('restaurant_id', restaurantId!).order('name');
      if (error) throw error;
      return data || [];
    },
  });

const toLocal = (iso: string) => {
  const d = new Date(iso); const pad = (n: number) => `${n}`.padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const isLive = (s: FlashSale) => s.is_active && new Date(s.start_at) <= new Date() && new Date(s.end_at) >= new Date();
const isScheduled = (s: FlashSale) => s.is_active && new Date(s.start_at) > new Date();
const isExpired = (s: FlashSale) => new Date(s.end_at) < new Date();

const FlashSales = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: sales = [], isLoading } = useFlashSales(restaurant?.id);
  const { data: items = [] } = useMenuItemsList(restaurant?.id);
  const save = useSaveFlashSale(restaurant?.id);
  const del = useDeleteFlashSale(restaurant?.id);

  const [editing, setEditing] = useState<Partial<FlashSale> | null>(null);

  const quickStart = async (hours: number, percent: number) => {
    if (!restaurant) return;
    const end = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
    try {
      await save.mutateAsync({
        restaurant_id: restaurant.id,
        title: `${percent}% Flash Sale`,
        discount_percent: percent,
        scope: 'all',
        selected_item_ids: [],
        start_at: new Date().toISOString(),
        end_at: end,
        is_active: true,
      });
      toast({ title: `${t('ownerFlash.startedToast')} — ${hours}h, ${percent}% off all items` });
    } catch (e: any) {
      toast({ title: t('ownerFlash.failed'), description: e.message, variant: 'destructive' });
    }
  };

  const handleSave = async () => {
    if (!editing || !restaurant) return;
    if (!editing.end_at) { toast({ title: t('ownerFlash.endTimeRequired'), variant: 'destructive' }); return; }
    try {
      await save.mutateAsync({ ...editing, restaurant_id: restaurant.id });
      toast({ title: t('ownerFlash.saved') }); setEditing(null);
    } catch (e: any) {
      toast({ title: t('ownerFlash.failed'), description: e.message, variant: 'destructive' });
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-extrabold flex items-center gap-2"><Zap className="w-5 h-5 text-primary" /> {t('ownerFlash.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('ownerFlash.subtitle')}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button size="sm" variant="outline" onClick={() => quickStart(2, 50)}>{t('ownerFlash.quick2h')}</Button>
          <Button size="sm" variant="outline" onClick={() => quickStart(4, 30)}>{t('ownerFlash.quick4h')}</Button>
          <Button onClick={() => setEditing({
            title: 'Flash Sale', discount_percent: 50, scope: 'all', selected_item_ids: [],
            start_at: new Date().toISOString(),
            end_at: new Date(Date.now() + 2 * 3600000).toISOString(),
            is_active: true,
          })} className="gap-2"><Plus className="w-4 h-4" /> {t('ownerFlash.custom')}</Button>
        </div>
      </div>

      {isLoading ? (
        <Card className="p-8 text-center"><Loader2 className="w-6 h-6 mx-auto animate-spin text-muted-foreground" /></Card>
      ) : sales.length === 0 ? (
        <Card className="p-8 text-center">
          <Zap className="w-12 h-12 mx-auto text-muted-foreground/40" />
          <p className="font-semibold mt-3">{t('ownerFlash.emptyTitle')}</p>
          <p className="text-sm text-muted-foreground mt-1">{t('ownerFlash.emptySub')}</p>
        </Card>
      ) : (
        <div className="grid gap-3">
          {sales.map((s) => (
            <Card key={s.id} className="p-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold">{s.title}</h3>
                    {isExpired(s) ? <Badge variant="secondary">{t('ownerFlash.expired')}</Badge>
                      : isLive(s) ? <Badge className="bg-green-600">{t('ownerFlash.live')}</Badge>
                      : isScheduled(s) ? <Badge className="bg-amber-500">{t('ownerFlash.scheduled')}</Badge>
                      : <Badge variant="outline">{t('ownerFlash.off')}</Badge>}
                    <Badge variant="outline">{s.discount_percent}% off</Badge>
                    <Badge variant="outline">{s.scope === 'all' ? t('ownerFlash.allItems') : `${s.selected_item_ids.length} ${t('ownerFlash.itemsCount')}`}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {new Date(s.start_at).toLocaleString()} — {new Date(s.end_at).toLocaleString()}
                  </p>
                  {isScheduled(s) && (
                    <p className="text-[11px] text-amber-600 mt-1 font-semibold">{t('ownerFlash.scheduledWarn')}</p>
                  )}
                  {isExpired(s) && (
                    <p className="text-[11px] text-muted-foreground mt-1">{t('ownerFlash.expiredNote')}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {isScheduled(s) && (
                    <Button size="sm" variant="default" className="gap-1" onClick={async () => {
                      const newEnd = new Date(s.end_at).getTime() > Date.now()
                        ? s.end_at
                        : new Date(Date.now() + 2 * 3600000).toISOString();
                      await save.mutateAsync({ ...s, start_at: new Date().toISOString(), end_at: newEnd, is_active: true });
                      toast({ title: t('ownerFlash.nowLive') });
                    }}><Play className="w-3.5 h-3.5" /> {t('ownerFlash.startNow')}</Button>
                  )}
                  {isExpired(s) && (
                    <Button size="sm" variant="outline" className="gap-1" onClick={async () => {
                      await save.mutateAsync({ ...s, start_at: new Date().toISOString(), end_at: new Date(Date.now() + 2 * 3600000).toISOString(), is_active: true });
                      toast({ title: t('ownerFlash.relaunchedToast') });
                    }}><Play className="w-3.5 h-3.5" /> {t('ownerFlash.relaunch')}</Button>
                  )}
                  <Switch checked={s.is_active} onCheckedChange={async (v) => {
                    await save.mutateAsync({ ...s, is_active: v });
                  }} />
                  <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>{t('ownerFlash.edit')}</Button>
                  <Button size="sm" variant="ghost" onClick={async () => {
                    if (confirm(t('ownerFlash.deleteConfirm'))) { await del.mutateAsync(s.id); toast({ title: t('ownerFlash.deleted') }); }
                  }}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing?.id ? t('ownerFlash.editTitle') : t('ownerFlash.newTitle')}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><Label>{t('ownerFlash.fieldTitle')}</Label>
              <Input value={editing?.title || ''} onChange={(e) => setEditing(p => ({ ...p!, title: e.target.value }))} /></div>
            <div><Label>{t('ownerFlash.discountPct')}</Label>
              <Input type="number" min={1} max={90} value={editing?.discount_percent || 50}
                onChange={(e) => setEditing(p => ({ ...p!, discount_percent: parseFloat(e.target.value) || 0 }))} /></div>
            <div><Label>{t('ownerFlash.scope')}</Label>
              <Select value={editing?.scope || 'all'} onValueChange={(v) => setEditing(p => ({ ...p!, scope: v as any }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t('ownerFlash.scopeAll')}</SelectItem>
                  <SelectItem value="selected">{t('ownerFlash.scopeSelected')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {editing?.scope === 'selected' && (
              <div className="border rounded-md p-2 max-h-48 overflow-y-auto space-y-1">
                {items.map((i: any) => {
                  const checked = (editing.selected_item_ids || []).includes(i.id);
                  return (
                    <label key={i.id} className="flex items-center gap-2 text-sm cursor-pointer">
                      <input type="checkbox" checked={checked} onChange={(e) => {
                        const cur = editing.selected_item_ids || [];
                        setEditing(p => ({ ...p!, selected_item_ids: e.target.checked ? [...cur, i.id] : cur.filter(x => x !== i.id) }));
                      }} />
                      <span>{i.name} · ৳{i.price}</span>
                    </label>
                  );
                })}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <div><Label>{t('ownerFlash.start')}</Label>
                <Input type="datetime-local" value={editing?.start_at ? toLocal(editing.start_at) : ''}
                  onChange={(e) => setEditing(p => ({ ...p!, start_at: new Date(e.target.value).toISOString() }))} /></div>
              <div><Label>{t('ownerFlash.end')}</Label>
                <Input type="datetime-local" value={editing?.end_at ? toLocal(editing.end_at) : ''}
                  onChange={(e) => setEditing(p => ({ ...p!, end_at: new Date(e.target.value).toISOString() }))} /></div>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={editing?.is_active ?? true} onCheckedChange={(v) => setEditing(p => ({ ...p!, is_active: v }))} />
              <Label>{t('ownerFlash.active')}</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>{t('ownerFlash.cancel')}</Button>
            <Button onClick={handleSave} disabled={save.isPending}>
              {save.isPending && <Loader2 className="w-4 h-4 mr-1 animate-spin" />} {t('ownerFlash.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default FlashSales;
