import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMenuAddonsOwner, useAddonMutations } from '@/hooks/useMenuAddons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Trash2, Plus, Sparkles } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

export const MenuItemAddonsEditor = ({ menuItemId, menuItemName }: { menuItemId: string; menuItemName: string }) => {
  const { t } = useTranslation();
  const { data: groups = [], isLoading } = useMenuAddonsOwner(menuItemId);
  const m = useAddonMutations(menuItemId);
  const [groupName, setGroupName] = useState('');
  const [groupMulti, setGroupMulti] = useState(true);
  const [optionInputs, setOptionInputs] = useState<Record<string, { name: string; price: string }>>({});

  const addGroup = async () => {
    if (!groupName.trim()) return;
    try {
      await m.createGroup.mutateAsync({ name: groupName.trim(), multi_select: groupMulti });
      setGroupName('');
      setGroupMulti(true);
      toast({ title: t('ownerComp.groupAdded') });
    } catch (e: any) {
      toast({ title: t('ownerComp.failed'), description: e.message, variant: 'destructive' });
    }
  };

  const addOption = async (groupId: string) => {
    const inp = optionInputs[groupId];
    if (!inp?.name?.trim()) return;
    try {
      await m.createOption.mutateAsync({
        group_id: groupId,
        name: inp.name.trim(),
        extra_price: Number(inp.price || 0),
      });
      setOptionInputs((s) => ({ ...s, [groupId]: { name: '', price: '' } }));
    } catch (e: any) {
      toast({ title: t('ownerComp.failed'), description: e.message, variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold">{t('ownerComp.addonsHeading', { name: menuItemName })}</p>
      </div>

      <Card className="p-3 space-y-2 bg-muted/30">
        <p className="text-xs font-bold">{t('ownerComp.newOptionGroup')}</p>
        <div className="flex gap-2">
          <Input
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder={t('ownerComp.groupNamePh')}
            className="text-sm h-9"
          />
          <Button size="sm" onClick={addGroup} disabled={m.createGroup.isPending}>
            <Plus className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex items-center justify-between">
          <Label className="text-xs">{t('ownerComp.allowMulti')}</Label>
          <Switch checked={groupMulti} onCheckedChange={setGroupMulti} />
        </div>
      </Card>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
      ) : groups.length === 0 ? (
        <p className="text-xs text-muted-foreground text-center py-4">{t('ownerComp.noAddonGroups')}</p>
      ) : (
        <div className="space-y-3">
          {groups.map((g) => (
            <Card key={g.id} className="p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{g.name}</p>
                  <p className="text-[10px] text-muted-foreground uppercase">
                    {g.multi_select ? t('ownerComp.multiSelect') : t('ownerComp.singleChoice')}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => {
                    if (confirm(t('ownerComp.deleteGroupConfirm'))) m.deleteGroup.mutate(g.id);
                  }}
                >
                  <Trash2 className="w-4 h-4 text-destructive" />
                </Button>
              </div>

              <div className="space-y-1">
                {g.options.length === 0 && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 italic px-2 py-1.5 rounded bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-900">
                    {t('ownerComp.noOptionsWarn')}
                  </p>
                )}
                {g.options.map((o) => (
                  <div key={o.id} className="flex items-center justify-between gap-2 text-sm bg-muted/40 rounded px-2 py-1.5">
                    <span className="truncate">{o.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {Number(o.extra_price) > 0 && (
                        <span className="text-xs font-bold text-primary">+৳{Number(o.extra_price).toFixed(0)}</span>
                      )}
                      <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => m.deleteOption.mutate(o.id)}>
                        <Trash2 className="w-3.5 h-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-1.5 pt-1">
                <Input
                  className="text-xs h-8 flex-1"
                  placeholder={t('ownerComp.optionNamePh')}
                  value={optionInputs[g.id]?.name ?? ''}
                  onChange={(e) =>
                    setOptionInputs((s) => ({ ...s, [g.id]: { name: e.target.value, price: s[g.id]?.price ?? '' } }))
                  }
                />
                <Input
                  className="text-xs h-8 w-20"
                  type="number"
                  step="1"
                  placeholder={t('ownerComp.extraPricePh')}
                  value={optionInputs[g.id]?.price ?? ''}
                  onChange={(e) =>
                    setOptionInputs((s) => ({ ...s, [g.id]: { name: s[g.id]?.name ?? '', price: e.target.value } }))
                  }
                />
                <button
                  type="button"
                  aria-label={t('ownerComp.addOption')}
                  onClick={() => addOption(g.id)}
                  disabled={m.createOption.isPending}
                  className="h-8 w-8 shrink-0 rounded-full flex items-center justify-center transition-all active:scale-90 bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};