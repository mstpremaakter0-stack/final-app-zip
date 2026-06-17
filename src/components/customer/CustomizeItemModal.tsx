import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useMenuAddons } from '@/hooks/useMenuAddons';
import type { CustomerMenuItem, SelectedAddon } from '@/lib/customerCart';
import { Sparkles, Plus, Check } from 'lucide-react';

interface Props {
  item: CustomerMenuItem | null;
  open: boolean;
  onClose: () => void;
  onConfirm: (addons: SelectedAddon[], note: string) => void;
  brandColor?: string;
}

export const CustomizeItemModal = ({ item, open, onClose, onConfirm, brandColor = 'hsl(var(--primary))' }: Props) => {
  const { t } = useTranslation();
  const { data: groups = [], isLoading } = useMenuAddons(item?.id);
  const [selected, setSelected] = useState<Record<string, Set<string>>>({});
  const [note, setNote] = useState('');

  useMemo(() => {
    setSelected({});
    setNote('');
  }, [item?.id]);

  const toggle = (groupId: string, optId: string, multi: boolean) => {
    setSelected((prev) => {
      const next = { ...prev };
      const cur = new Set(next[groupId] ?? []);
      if (multi) {
        cur.has(optId) ? cur.delete(optId) : cur.add(optId);
      } else {
        cur.clear();
        cur.add(optId);
      }
      next[groupId] = cur;
      return next;
    });
  };

  const chosenAddons: SelectedAddon[] = useMemo(() => {
    const out: SelectedAddon[] = [];
    for (const g of groups) {
      const set = selected[g.id];
      if (!set) continue;
      for (const opt of g.options) {
        if (set.has(opt.id)) {
          out.push({ addon_option_id: opt.id, name: opt.name, extra_price: Number(opt.extra_price) });
        }
      }
    }
    return out;
  }, [groups, selected]);

  const paidAddons = chosenAddons.filter((a) => a.extra_price > 0);
  const extraTotal = chosenAddons.reduce((s, a) => s + a.extra_price, 0);
  const totalUnit = (item ? Number(item.price) : 0) + extraTotal;

  const handleAdd = () => {
    onConfirm(chosenAddons, note.trim());
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color: brandColor }} />
            {t('customer_extra.customizeTitle')} {item?.name}
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="py-8 text-center text-muted-foreground text-sm">{t('common.loading')}</div>
        ) : (
          <div className="space-y-4">
            {groups.length === 0 && (
              <p className="text-xs text-muted-foreground">{t('customer_extra.noCustomOpts')}</p>
            )}

            {groups.map((g) => (
              <div key={g.id} className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <p className="font-bold text-sm">{g.name}</p>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
                    {g.multi_select ? t('customer_extra.multiChoice') : t('customer_extra.singleChoice')}
                  </p>
                </div>
                <div className="space-y-1">
                  {g.options.length === 0 && (
                    <p className="text-[11px] text-muted-foreground italic px-3 py-2 rounded-lg border border-dashed">
                      {t('customer_extra.noOptsInGroup')}
                    </p>
                  )}
                  {g.options.map((o) => {
                    const checked = selected[g.id]?.has(o.id) ?? false;
                    const price = Number(o.extra_price);
                    return (
                      <div
                        key={o.id}
                        onClick={() => toggle(g.id, o.id, g.multi_select)}
                        className={`flex items-center justify-between gap-3 p-3 rounded-lg border cursor-pointer transition ${checked ? 'bg-primary/10 border-primary' : 'border-border hover:bg-muted'}`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className="text-sm truncate font-medium">{o.name}</span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {price > 0 ? (
                            <span className="text-xs font-bold text-primary">+৳{price.toFixed(0)}</span>
                          ) : (
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">{t('customer_extra.freeLabel')}</span>
                          )}
                          <button
                            type="button"
                            aria-label={checked ? `Remove ${o.name}` : `Add ${o.name}`}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggle(g.id, o.id, g.multi_select);
                            }}
                            className={`h-9 w-9 rounded-full flex items-center justify-center transition-all active:scale-90 shrink-0 ${
                              checked
                                ? 'bg-primary text-primary-foreground shadow-md'
                                : 'border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground'
                            }`}
                            style={!checked ? { backgroundColor: 'transparent' } : { backgroundColor: brandColor }}
                          >
                            {checked ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" strokeWidth={3} />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="space-y-1.5 border-t pt-3">
              <p className="text-xs font-bold">📝 {t('customer_extra.specialNote')}</p>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('customer_extra.specialNotePh')}
                maxLength={200}
              />
            </div>

            {paidAddons.length > 0 && (
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    {t('customer_extra.paidAddons', { count: paidAddons.length })}
                  </p>
                  <p className="text-xs font-extrabold" style={{ color: brandColor }}>
                    +৳{extraTotal.toFixed(2)}
                  </p>
                </div>
                <ul className="space-y-0.5">
                  {paidAddons.map((a, i) => (
                    <li key={i} className="flex justify-between text-[11px] text-muted-foreground">
                      <span className="truncate pr-2">{a.name}</span>
                      <span className="font-semibold tabular-nums shrink-0">+৳{a.extra_price.toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <p className="text-sm text-muted-foreground">{t('customer_extra.itemTotal')}</p>
              <p className="text-lg font-extrabold">৳{totalUnit.toFixed(2)}</p>
            </div>

            <Button onClick={handleAdd} className="w-full rounded-xl" style={{ background: brandColor }}>
              {t('customer_extra.addToCartFull')}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
