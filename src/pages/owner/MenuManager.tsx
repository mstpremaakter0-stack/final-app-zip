import { useState, useMemo } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useRestaurantTier } from '@/hooks/useRestaurantTier';
import { UpgradePrompt } from '@/components/UpgradePrompt';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus, Pencil, Trash2, Flame, Lock, Settings2, Info, PackageX, PackageCheck } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { imgThumb } from '@/lib/imageTransform';
import { purgeEdgeMenuCache } from '@/lib/edgeCache';
import { useTranslation } from 'react-i18next';
import { MenuItemAddonsEditor } from '@/components/owner/MenuItemAddonsEditor';
import MenuImageUploader from '@/components/owner/MenuImageUploader';
import { safeUpdate, ConflictError } from '@/lib/conflictUpdate';
import { useDraftAutoSave, readDraft, clearDraft } from '@/lib/formDraft';
import { ConflictResolutionModal, ConflictField } from '@/components/ConflictResolutionModal';

interface MenuItem {
  id: string;
  name: string;
  price: number;
  image: string | null;
  category: string;
  description: string | null;
  is_hot_deal: boolean;
  is_available: boolean;
  meal_periods?: string[] | null;
  weather_tags?: string[] | null;
  updated_at?: string | null;
}

const CONFLICT_FIELDS: ConflictField[] = [
  { key: 'name', label: 'Name' },
  { key: 'price', label: 'Price', type: 'number' },
  { key: 'category', label: 'Category' },
  { key: 'description', label: 'Description' },
];

const ALL_PERIODS = ['breakfast', 'lunch', 'snack', 'dinner', 'late_night'] as const;
const PERIOD_LABEL: Record<string, string> = {
  breakfast: '🌅 Breakfast', lunch: '☀️ Lunch', snack: '🍿 Snack', dinner: '🌙 Dinner', late_night: '🌃 Late night'
};
const WEATHER_TAGS = ['rainy', 'hot', 'cold'] as const;
const WEATHER_LABEL: Record<string, string> = { rainy: '🌧️ Rainy', hot: '🥵 Hot', cold: '🥶 Cold' };
const FITNESS_TAGS = ['healthy', 'high_protein', 'low_calorie', 'vegan', 'keto', 'gluten_free'] as const;
const FITNESS_LABEL: Record<string, string> = {
  healthy: '🥗 Healthy',
  high_protein: '💪 High Protein',
  low_calorie: '🔥 Low Calorie',
  vegan: '🌱 Vegan',
  keto: '🥑 Keto',
  gluten_free: '🌾 Gluten Free',
};

const blank = {
  name: '', price: '', image: '', category: 'Main Course', description: '',
  is_hot_deal: false, is_available: true,
  meal_periods: ['all_day'] as string[],
  weather_tags: [] as string[],
};

const PRESET_TAGS: string[] = [...WEATHER_TAGS, ...FITNESS_TAGS];

const MenuManager = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: restaurant } = useOwnerRestaurant();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [form, setForm] = useState<typeof blank>(blank);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [customTagInput, setCustomTagInput] = useState('');
  const [conflict, setConflict] = useState<{ server: any; client: any } | null>(null);
  const { tier, menuLimit } = useRestaurantTier(restaurant?.id);

  // Autosave the form as a draft so unsubmitted edits survive reloads and conflicts.
  useDraftAutoSave('menu_items', editing?.id ?? null, form);

  const PAGE_SIZE = 20; // Phase 5: never load more than 20 items at once
  const {
    data: pages,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['menu', restaurant?.id],
    enabled: !!restaurant,
    initialPageParam: 0,
    queryFn: async ({ pageParam = 0 }) => {
      const from = pageParam * PAGE_SIZE;
      const to = from + PAGE_SIZE - 1;
      const { data, error } = await supabase
        .from('menu_items')
        .select('id,name,price,image,category,description,is_hot_deal,is_available,meal_periods,weather_tags,created_at,updated_at')
        .eq('restaurant_id', restaurant!.id)
        .order('created_at', { ascending: false })
        .range(from, to);
      if (error) throw error;
      return data as MenuItem[];
    },
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < PAGE_SIZE ? undefined : allPages.length,
  });
  const items = useMemo(() => pages?.pages.flat() ?? [], [pages]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: any = {
        restaurant_id: restaurant!.id,
        name: form.name,
        price: Number(form.price),
        image: form.image || null,
        category: form.category,
        description: form.description || null,
        is_hot_deal: form.is_hot_deal,
        is_available: form.is_available,
        meal_periods: form.meal_periods.length > 0 ? form.meal_periods : ['all_day'],
        weather_tags: form.weather_tags,
      };
      if (editing) {
        // Optimistic concurrency — server raises P0001 if updated_at changed.
        try {
          await safeUpdate({
            table: 'menu_items',
            id: editing.id,
            expected_updated_at: editing.updated_at ?? new Date(0).toISOString(),
            patch: {
              name: payload.name,
              price: payload.price,
              image: payload.image,
              category: payload.category,
              description: payload.description,
              is_hot_deal: payload.is_hot_deal,
              is_available: payload.is_available,
            },
          });
        } catch (e) {
          if (e instanceof ConflictError) {
            setConflict({ server: e.serverRow, client: payload });
            // Don't throw — leave dialog open, user resolves via modal.
            throw new Error('__conflict_handled__');
          }
          throw e;
        }
      } else {
        const { error } = await supabase.from('menu_items').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['menu', restaurant?.id] });
      purgeEdgeMenuCache(restaurant?.id);
      toast({ title: editing ? t('ownerMenu.updated') : t('ownerMenu.added') });
      if (editing) clearDraft('menu_items', editing.id);
      setOpen(false);
      setEditing(null);
      setForm(blank);
    },
    onError: (e: Error) => {
      if (e.message === '__conflict_handled__') return; // modal already open
      toast({ title: t('common.error'), description: e.message, variant: 'destructive' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('menu_items').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['menu', restaurant?.id] });
      purgeEdgeMenuCache(restaurant?.id);
      toast({ title: t('ownerMenu.deleted') });
    },
  });

  // 1-click stock-out toggle — flips is_available so customer menu hides/shows in realtime
  const toggleStockMutation = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: boolean }) => {
      const { error } = await supabase.from('menu_items').update({ is_available: next }).eq('id', id);
      if (error) throw error;
    },
    onMutate: async ({ id, next }) => {
      await qc.cancelQueries({ queryKey: ['menu', restaurant?.id] });
      const prev = qc.getQueryData<any>(['menu', restaurant?.id]);
      qc.setQueryData<any>(['menu', restaurant?.id], (old: any) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page: MenuItem[]) =>
            page.map((it) => (it.id === id ? { ...it, is_available: next } : it)),
          ),
        };
      });
      return { prev };
    },
    onError: (e: Error, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(['menu', restaurant?.id], ctx.prev);
      toast({ title: t('common.error'), description: e.message, variant: 'destructive' });
    },
    onSuccess: (_d, { next }) => {
      purgeEdgeMenuCache(restaurant?.id);
      toast({ title: next ? '✅ In stock' : '🚫 Stock out', description: next ? 'Customer menu-এ দেখাবে' : 'Customer menu থেকে hide হয়েছে' });
    },
  });

  const openEdit = (item: MenuItem) => {
    setEditing(item);
    const fromItem = {
      name: item.name,
      price: String(item.price),
      image: item.image || '',
      category: item.category,
      description: item.description || '',
      is_hot_deal: item.is_hot_deal,
      is_available: item.is_available,
      meal_periods: (item.meal_periods && item.meal_periods.length > 0 ? item.meal_periods : ['all_day']) as string[],
      weather_tags: (item.weather_tags ?? []) as string[],
    };
    // Restore unsaved draft if newer than server snapshot.
    const draft = readDraft<typeof blank>('menu_items', item.id);
    if (draft) {
      const useDraft = window.confirm('📝 আপনার unsaved changes পাওয়া গেছে। Restore করবেন?');
      setForm(useDraft ? draft : fromItem);
      if (!useDraft) clearDraft('menu_items', item.id);
    } else {
      setForm(fromItem);
    }
    setOpen(true);
  };

  const openNew = () => {
    setEditing(null);
    setForm(blank);
    setOpen(true);
  };

  const atLimit = items.length >= menuLimit;
  const handleAddClick = (e: React.MouseEvent) => {
    if (atLimit) {
      e.preventDefault();
      e.stopPropagation();
      setUpgradeOpen(true);
      return;
    }
    openNew();
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl">
      <UpgradePrompt open={upgradeOpen} onClose={() => setUpgradeOpen(false)} feature="unlimited_menu" currentTier={tier} />
      <div className="flex items-center justify-between mb-5 flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-extrabold">{t('owner.menuTitle')}</h2>
          <p className="text-sm text-muted-foreground">
            {t('ownerMenu.itemCount', { count: items.length })}
            {menuLimit !== Infinity && <span className="ml-1">/ {menuLimit}</span>}
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button onClick={handleAddClick} className="rounded-xl">
              {atLimit ? <Lock className="w-4 h-4 mr-1" /> : <Plus className="w-4 h-4 mr-1" />}
              {atLimit ? t('common.update') : t('owner.addItem')}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editing ? t('ownerMenu.editItem') : t('ownerMenu.addItem')}</DialogTitle>
            </DialogHeader>
            <form onSubmit={(e) => { e.preventDefault(); saveMutation.mutate(); }} className="space-y-3">
              <div><Label>{t('ownerMenu.name')}</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>{t('ownerMenu.price')}</Label><Input type="number" step="0.01" required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></div>
                <div><Label>{t('ownerMenu.category')}</Label><Input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></div>
              </div>
              <div className="space-y-1.5"><Label>{t('ownerMenu.imageUrl')}</Label><MenuImageUploader value={form.image} onChange={(url) => setForm({ ...form, image: url })} restaurantId={restaurant?.id} /></div>
              <div><Label>{t('ownerMenu.description')}</Label><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              <div className="flex items-center justify-between"><Label>{t('ownerMenu.hotDeal')}</Label><Switch checked={form.is_hot_deal} onCheckedChange={(v) => setForm({ ...form, is_hot_deal: v })} /></div>
              <div className="flex items-center justify-between"><Label>{t('ownerMenu.available')}</Label><Switch checked={form.is_available} onCheckedChange={(v) => setForm({ ...form, is_available: v })} /></div>

              <div className="space-y-1.5 border-t pt-3">
                <Label className="text-xs">{t('ownerMenu.mealPeriods')}</Label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, meal_periods: form.meal_periods.includes('all_day') ? [] : ['all_day'] })}
                    className={`px-2.5 py-1 rounded-full text-xs font-bold border ${form.meal_periods.includes('all_day') ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border'}`}
                  >{t('ownerMenu.allDay')}</button>
                  {ALL_PERIODS.map((p) => {
                    const active = form.meal_periods.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          const next = active
                            ? form.meal_periods.filter((x) => x !== p)
                            : [...form.meal_periods.filter((x) => x !== 'all_day'), p];
                          setForm({ ...form, meal_periods: next });
                        }}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border ${active ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border'}`}
                      >{PERIOD_LABEL[p]}</button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t('ownerMenu.weatherTags')}</Label>
                <p className="text-[10px] text-muted-foreground">{t('ownerMenu.weatherTagsHint')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {WEATHER_TAGS.map((w) => {
                    const active = form.weather_tags.includes(w);
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setForm({
                          ...form,
                          weather_tags: active ? form.weather_tags.filter((x) => x !== w) : [...form.weather_tags, w],
                        })}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border ${active ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border'}`}
                      >{WEATHER_LABEL[w]}</button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t('ownerMenu.fitnessTags')}</Label>
                <p className="text-[10px] text-muted-foreground">{t('ownerMenu.fitnessTagsHint')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {FITNESS_TAGS.map((w) => {
                    const active = form.weather_tags.includes(w);
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setForm({
                          ...form,
                          weather_tags: active ? form.weather_tags.filter((x) => x !== w) : [...form.weather_tags, w],
                        })}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold border ${active ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border'}`}
                      >{FITNESS_LABEL[w]}</button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{t('ownerMenu.customTags')}</Label>
                <p className="text-[10px] text-muted-foreground">{t('ownerMenu.customTagsHint')}</p>
                <div className="flex gap-1.5">
                  <Input
                    value={customTagInput}
                    onChange={(e) => setCustomTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const v = customTagInput.trim().toLowerCase().replace(/\s+/g, '_').slice(0, 30);
                        if (v && !form.weather_tags.includes(v)) {
                          setForm({ ...form, weather_tags: [...form.weather_tags, v] });
                        }
                        setCustomTagInput('');
                      }
                    }}
                    placeholder={t('ownerMenu.typeAndEnter')}
                    className="text-xs h-8"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const v = customTagInput.trim().toLowerCase().replace(/\s+/g, '_').slice(0, 30);
                      if (v && !form.weather_tags.includes(v)) {
                        setForm({ ...form, weather_tags: [...form.weather_tags, v] });
                      }
                      setCustomTagInput('');
                    }}
                  >{t('ownerMenu.addBtn')}</Button>
                </div>
                {form.weather_tags.filter((t) => !PRESET_TAGS.includes(t)).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {form.weather_tags.filter((t) => !PRESET_TAGS.includes(t)).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setForm({ ...form, weather_tags: form.weather_tags.filter((x) => x !== t) })}
                        className="px-2.5 py-1 rounded-full text-xs font-bold border bg-primary text-primary-foreground border-primary"
                        title="Click to remove"
                      >🏷️ {t.replace(/_/g, ' ')} ✕</button>
                    ))}
                  </div>
                )}
              </div>

              <Button type="submit" className="w-full" disabled={saveMutation.isPending}>{saveMutation.isPending ? t('ownerMenu.saving') : t('ownerMenu.save')}</Button>

              {editing && (
                <div className="border-t pt-4 mt-2">
                  <MenuItemAddonsEditor menuItemId={editing.id} menuItemName={editing.name} />
                </div>
              )}
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {items.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">{t('ownerMenu.noItemsYet')}</Card>
      ) : (
        <>
          <Card className="p-3 mb-3 bg-primary/5 border-primary/20 flex items-start gap-2">
            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold mb-0.5">{t('ownerMenu.addonsCardTitle')}</p>
              <p className="text-muted-foreground">{t('ownerMenu.addonsCardDesc')}</p>
            </div>
          </Card>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {items.map((item) => (
              <Card key={item.id} className="p-3 flex gap-3">
                {item.image ? (
                  <img
                    src={imgThumb(item.image)}
                    alt={item.name}
                    loading="lazy"
                    decoding="async"
                    className="w-20 h-20 rounded-lg object-cover bg-secondary"
                    onError={(e) => {
                      const el = e.currentTarget as HTMLImageElement;
                      // 1st fallback: try original URL (transform endpoint may be unavailable)
                      if (el.src !== item.image && item.image) { el.src = item.image; return; }
                      // 2nd fallback: placeholder
                      el.onerror = null;
                      el.src = '/placeholder.svg';
                    }}
                  />
                ) : (
                  <div className="w-20 h-20 rounded-lg bg-secondary flex items-center justify-center text-muted-foreground text-xs">{t('ownerMenu.noImg')}</div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="font-bold truncate">{item.name}</p>
                    {item.is_hot_deal && <Flame className="w-3.5 h-3.5 text-primary shrink-0" />}
                  </div>
                  <p className="text-xs text-muted-foreground">{item.category}</p>
                  <p className="text-primary font-bold text-sm mt-1">৳{Number(item.price).toFixed(0)}</p>
                  {!item.is_available && <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded">{t('ownerMenu.unavailable')}</span>}
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2 h-7 text-[11px] gap-1 border-primary/40 hover:bg-primary hover:text-primary-foreground"
                    onClick={() => openEdit(item)}
                  >
                    <Settings2 className="w-3 h-3" /> {t('ownerMenu.addonsBtn')}
                  </Button>
                </div>
                <div className="flex flex-col gap-1">
                  <Button
                    size="icon"
                    variant={item.is_available ? 'ghost' : 'default'}
                    title={item.is_available ? 'Stock out করুন' : 'In stock করুন'}
                    onClick={() => toggleStockMutation.mutate({ id: item.id, next: !item.is_available })}
                    disabled={toggleStockMutation.isPending}
                  >
                    {item.is_available
                      ? <PackageX className="w-4 h-4 text-amber-600" />
                      : <PackageCheck className="w-4 h-4" />}
                  </Button>
                  <Button size="icon" variant="ghost" onClick={() => openEdit(item)}><Pencil className="w-4 h-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => { if (confirm(t('ownerMenu.deleteConfirm'))) deleteMutation.mutate(item.id); }}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                </div>
              </Card>
            ))}
          </div>
          {hasNextPage && (
            <div className="flex justify-center pt-4">
              <Button
                variant="outline"
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="rounded-xl"
              >
                {isFetchingNextPage ? t('ownerMenu.loading') : t('ownerMenu.loadMore', { shown: items.length })}
              </Button>
            </div>
          )}
        </>
      )}

      {conflict && editing && (
        <ConflictResolutionModal
          open={!!conflict}
          serverRow={conflict.server}
          clientRow={conflict.client}
          fields={CONFLICT_FIELDS}
          onTakeServer={() => {
            clearDraft('menu_items', editing.id);
            setConflict(null);
            setOpen(false);
            setEditing(null);
            setForm(blank);
            qc.invalidateQueries({ queryKey: ['menu', restaurant?.id] });
            toast({ title: 'Server version রাখা হয়েছে।' });
          }}
          onCancel={() => setConflict(null)}
          onResolve={async (merged, newExpected) => {
            try {
              await safeUpdate({
                table: 'menu_items',
                id: editing.id,
                expected_updated_at: newExpected,
                patch: {
                  name: String(merged.name ?? ''),
                  price: Number(merged.price ?? 0),
                  category: String(merged.category ?? ''),
                  description: merged.description != null ? String(merged.description) : null,
                },
              });
              clearDraft('menu_items', editing.id);
              setConflict(null);
              setOpen(false);
              setEditing(null);
              setForm(blank);
              qc.invalidateQueries({ queryKey: ['menu', restaurant?.id] });
              purgeEdgeMenuCache(restaurant?.id);
              toast({ title: '✅ Merged save সফল' });
            } catch (e) {
              if (e instanceof ConflictError) {
                // Another change landed while modal was open — refresh server side.
                setConflict({ server: e.serverRow, client: merged });
                toast({ title: 'আবার conflict — server-এর নতুন version দেখানো হলো।', variant: 'destructive' });
              } else {
                toast({ title: 'Save ব্যর্থ', description: (e as Error).message, variant: 'destructive' });
              }
            }
          }}
        />
      )}
    </div>
  );
};

export default MenuManager;
