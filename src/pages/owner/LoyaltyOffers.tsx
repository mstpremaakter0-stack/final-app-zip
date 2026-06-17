import { useState } from 'react';
import { Plus, Pencil, Trash2, Coins, Sparkles, Power, PowerOff, Calendar } from 'lucide-react';
import { useTranslation, Trans } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import {
  useLoyaltyOffers,
  useSaveLoyaltyOffer,
  useDeleteLoyaltyOffer,
  LoyaltyOffer,
} from '@/hooks/useLoyaltyOffers';

type Draft = Partial<LoyaltyOffer>;

const emptyDraft = (): Draft => ({
  title: '',
  description: '',
  discount_percent: 5,
  min_order_amount: 0,
  max_discount_amount: null,
  start_at: null,
  end_at: null,
  is_active: true,
});

const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 16);
};

const fromLocalInput = (val: string): string | null => {
  if (!val) return null;
  return new Date(val).toISOString();
};

const OwnerLoyaltyOffers = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { data: offers = [], isLoading } = useLoyaltyOffers(restaurant?.id);
  const save = useSaveLoyaltyOffer(restaurant?.id);
  const del = useDeleteLoyaltyOffer(restaurant?.id);

  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft());

  const openNew = () => {
    setDraft(emptyDraft());
    setOpen(true);
  };
  const openEdit = (o: LoyaltyOffer) => {
    setDraft({ ...o });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!draft.title?.trim()) return;
    await save.mutateAsync(draft);
    setOpen(false);
  };

  const toggleActive = (o: LoyaltyOffer) =>
    save.mutate({ id: o.id, ...o, is_active: !o.is_active });

  return (
    <div className="px-4 py-6 max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <Coins className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-extrabold">{t('ownerLoyalty.title')}</h1>
          </div>
          <p className="text-sm text-muted-foreground max-w-xl">
            <Trans i18nKey="ownerLoyalty.subtitle" components={{ strong: <strong className="text-foreground" /> }} />
          </p>
        </div>
        <Button onClick={openNew} className="shrink-0">
          <Plus className="w-4 h-4 mr-1.5" /> {t('ownerLoyalty.newOffer')}
        </Button>
      </div>


      {/* List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-muted/40 animate-pulse" />
          ))}
        </div>
      ) : offers.length === 0 ? (
        <div className="text-center py-16 border-2 border-dashed border-border rounded-2xl">
          <Coins className="w-12 h-12 text-muted-foreground/40 mx-auto mb-3" />
          <p className="text-sm text-muted-foreground">{t('ownerLoyalty.emptyTitle')}</p>
          <p className="text-xs text-muted-foreground/70 mt-1">{t('ownerLoyalty.emptySub')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {offers.map((o) => (
            <div
              key={o.id}
              className={`rounded-2xl border p-4 transition ${
                o.is_active
                  ? 'border-primary/30 bg-card shadow-sm'
                  : 'border-border bg-muted/30 opacity-70'
              }`}
            >
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-bold text-base truncate">{o.title}</h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                      {o.discount_percent}% OFF
                    </span>
                    {!o.is_active && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        {t('ownerLoyalty.off')}
                      </span>
                    )}
                  </div>
                  {o.description && (
                    <p className="text-xs text-muted-foreground mb-2">{o.description}</p>
                  )}
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    {o.min_order_amount > 0 && (
                      <span>{t('ownerLoyalty.minOrder')}: <strong className="text-foreground">৳{o.min_order_amount}</strong></span>
                    )}
                    {o.max_discount_amount && (
                      <span>{t('ownerLoyalty.maxDiscount')}: <strong className="text-foreground">৳{o.max_discount_amount}</strong></span>
                    )}
                    {(o.start_at || o.end_at) && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {o.start_at ? new Date(o.start_at).toLocaleDateString() : t('ownerLoyalty.anytime')}
                        {' → '}
                        {o.end_at ? new Date(o.end_at).toLocaleDateString() : t('ownerLoyalty.forever')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => toggleActive(o)}
                    title={o.is_active ? t('ownerLoyalty.disable') : t('ownerLoyalty.enable')}
                  >
                    {o.is_active ? <Power className="w-4 h-4 text-emerald-500" /> : <PowerOff className="w-4 h-4" />}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => openEdit(o)}>
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (confirm(t('ownerLoyalty.deleteConfirm', { title: o.title }))) del.mutate(o.id);
                    }}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{draft.id ? t('ownerLoyalty.editOffer') : t('ownerLoyalty.newOfferTitle')}</DialogTitle>
            <DialogDescription className="text-xs">
              {t('ownerLoyalty.dialogDesc')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">{t('ownerLoyalty.fieldTitle')} *</Label>
              <Input
                value={draft.title || ''}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder={t('ownerLoyalty.titlePlaceholder')}
              />
            </div>
            <div>
              <Label className="text-xs">{t('ownerLoyalty.description')}</Label>
              <Textarea
                value={draft.description || ''}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder={t('ownerLoyalty.descPlaceholder')}
                rows={2}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">{t('ownerLoyalty.discountPct')} *</Label>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={draft.discount_percent ?? 5}
                  onChange={(e) =>
                    setDraft({ ...draft, discount_percent: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div>
                <Label className="text-xs">{t('ownerLoyalty.minOrderField')}</Label>
                <Input
                  type="number"
                  min={0}
                  value={draft.min_order_amount ?? 0}
                  onChange={(e) =>
                    setDraft({ ...draft, min_order_amount: Number(e.target.value) || 0 })
                  }
                />
              </div>
            </div>
            <div>
              <Label className="text-xs">{t('ownerLoyalty.maxDiscountField')}</Label>
              <Input
                type="number"
                min={0}
                value={draft.max_discount_amount ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    max_discount_amount: e.target.value ? Number(e.target.value) : null,
                  })
                }
                placeholder={t('ownerLoyalty.noCap')}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">{t('ownerLoyalty.start')}</Label>
                <Input
                  type="datetime-local"
                  value={toLocalInput(draft.start_at)}
                  onChange={(e) =>
                    setDraft({ ...draft, start_at: fromLocalInput(e.target.value) })
                  }
                />
              </div>
              <div>
                <Label className="text-xs">{t('ownerLoyalty.end')}</Label>
                <Input
                  type="datetime-local"
                  value={toLocalInput(draft.end_at)}
                  onChange={(e) =>
                    setDraft({ ...draft, end_at: fromLocalInput(e.target.value) })
                  }
                />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-border p-3">
              <div>
                <p className="text-sm font-semibold">{t('ownerLoyalty.active')}</p>
                <p className="text-[11px] text-muted-foreground">{t('ownerLoyalty.activeHint')}</p>
              </div>
              <Switch
                checked={draft.is_active ?? true}
                onCheckedChange={(v) => setDraft({ ...draft, is_active: v })}
              />
            </div>
            <Button
              onClick={handleSave}
              disabled={save.isPending || !draft.title?.trim()}
              className="w-full"
            >
              {save.isPending ? t('ownerLoyalty.saving') : draft.id ? t('ownerLoyalty.update') : t('ownerLoyalty.create')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default OwnerLoyaltyOffers;
