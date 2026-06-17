import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Trash2, Plus, Crown, Award, UserPlus, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import {
  useMembershipTiers,
  useUpsertTier,
  useDeleteTier,
  useIssuedMemberships,
  useIssueCard,
  useDeactivateMembership,
  useTopSpendersForOwner,
} from '@/hooks/useMemberships';
import { toast } from '@/hooks/use-toast';
import { maskPhone, normalizePhone, isValidBdPhone } from '@/lib/phoneMask';

const Memberships = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const restaurantId = restaurant?.id;

  const { data: tiers = [] } = useMembershipTiers(restaurantId);
  const { data: issued = [] } = useIssuedMemberships(restaurantId);
  const { data: topSpenders = [] } = useTopSpendersForOwner(restaurantId);

  const upsertTier = useUpsertTier(restaurantId);
  const deleteTier = useDeleteTier(restaurantId);
  const issueCard = useIssueCard(restaurantId);
  const deactivate = useDeactivateMembership(restaurantId);

  // Tier form
  const [tierName, setTierName] = useState('');
  const [tierColor, setTierColor] = useState('#D4AF37');
  const [tierDiscount, setTierDiscount] = useState('10');
  const [tierPerks, setTierPerks] = useState('');

  // Issue form
  const [issuePhone, setIssuePhone] = useState('');
  const [issueTierId, setIssueTierId] = useState<string>('');

  if (!restaurantId) return <div className="p-6">{t('ownerMembers.loading')}</div>;

  const handleAddTier = () => {
    if (!tierName.trim()) return toast({ title: t('ownerMembers.tierNameRequired'), variant: 'destructive' });
    const pct = Number(tierDiscount);
    if (isNaN(pct) || pct < 0 || pct > 100) return toast({ title: t('ownerMembers.discountRange'), variant: 'destructive' });
    upsertTier.mutate(
      { name: tierName.trim(), color: tierColor, discount_percent: pct, perks: tierPerks.trim() || null },
      {
        onSuccess: () => {
          toast({ title: t('ownerMembers.tierAdded') });
          setTierName(''); setTierPerks(''); setTierDiscount('10');
        },
        onError: (e: Error) => toast({ title: t('ownerMembers.failed'), description: e.message, variant: 'destructive' }),
      }
    );
  };

  const handleIssue = (phoneOverride?: string) => {
    const phone = phoneOverride || issuePhone;
    if (!isValidBdPhone(phone)) return toast({ title: t('ownerMembers.validPhoneRequired'), variant: 'destructive' });
    if (!issueTierId) return toast({ title: t('ownerMembers.selectTierToast'), variant: 'destructive' });
    issueCard.mutate(
      { phone: normalizePhone(phone), tier_id: issueTierId },
      {
        onSuccess: () => { toast({ title: t('ownerMembers.cardIssued') }); setIssuePhone(''); },
        onError: (e: Error) => toast({ title: t('ownerMembers.failed'), description: e.message, variant: 'destructive' }),
      }
    );
  };

  const quickIssue = (phone: string, tier_id: string, tierLabel: string) => {
    if (!isValidBdPhone(phone)) return toast({ title: t('ownerMembers.invalidPhone'), variant: 'destructive' });
    issueCard.mutate(
      { phone: normalizePhone(phone), tier_id },
      {
        onSuccess: () => toast({ title: t('ownerMembers.tierCardIssued', { tier: tierLabel }), description: maskPhone(phone) }),
        onError: (e: Error) => toast({ title: t('ownerMembers.failed'), description: e.message, variant: 'destructive' }),
      }
    );
  };

  const tierName_byId = (id: string) => tiers.find((tt) => tt.id === id)?.name || '—';
  const tierColor_byId = (id: string) => tiers.find((tt) => tt.id === id)?.color || '#D4AF37';

  return (
    <div className="p-4 md:p-6 max-w-5xl">
      <div className="mb-6">
        <h2 className="text-2xl font-extrabold flex items-center gap-2"><Crown className="w-6 h-6 text-primary" /> {t('ownerMembers.title')}</h2>
        <p className="text-sm text-muted-foreground">{t('ownerMembers.subtitle')}</p>
      </div>

      <Tabs defaultValue="tiers">
        <TabsList>
          <TabsTrigger value="tiers"><Award className="w-4 h-4 mr-1" /> {t('ownerMembers.tabTiers')}</TabsTrigger>
          <TabsTrigger value="issue"><UserPlus className="w-4 h-4 mr-1" /> {t('ownerMembers.tabIssue')}</TabsTrigger>
        </TabsList>

        <TabsContent value="tiers" className="space-y-4">
          <Card className="p-4">
            <h3 className="font-bold mb-3">{t('ownerMembers.addTier')}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label>{t('ownerMembers.name')}</Label>
                <Input value={tierName} onChange={(e) => setTierName(e.target.value)} placeholder="Gold" />
              </div>
              <div>
                <Label>{t('ownerMembers.discountPct')}</Label>
                <Input type="number" value={tierDiscount} onChange={(e) => setTierDiscount(e.target.value)} />
              </div>
              <div>
                <Label>{t('ownerMembers.color')}</Label>
                <div className="flex gap-2 items-center">
                  <input type="color" value={tierColor} onChange={(e) => setTierColor(e.target.value)} className="h-10 w-14 rounded border" />
                  <Input value={tierColor} onChange={(e) => setTierColor(e.target.value)} />
                </div>
              </div>
              <div>
                <Label>{t('ownerMembers.perks')}</Label>
                <Input value={tierPerks} onChange={(e) => setTierPerks(e.target.value)} placeholder={t('ownerMembers.perksPlaceholder')} />
              </div>
            </div>
            <Button onClick={handleAddTier} disabled={upsertTier.isPending} className="mt-3">
              <Plus className="w-4 h-4 mr-1" /> {t('ownerMembers.addBtn')}
            </Button>
          </Card>

          <div className="space-y-2">
            {tiers.length === 0 && (
              <Card className="p-6 text-center text-muted-foreground">{t('ownerMembers.noTiers')}</Card>
            )}
            {tiers.map((tt) => (
              <Card key={tt.id} className="p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold" style={{ backgroundColor: tt.color }}>
                  {tt.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold">{tt.name} <span className="text-primary">· {tt.discount_percent}% {t('ownerMembers.off')}</span></p>
                  {tt.perks && <p className="text-xs text-muted-foreground truncate">{tt.perks}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    checked={tt.is_active}
                    onCheckedChange={(v) => upsertTier.mutate({ ...tt, is_active: v })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => { if (confirm(t('ownerMembers.deleteTierConfirm'))) deleteTier.mutate(tt.id); }}
                  >
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="issue" className="space-y-4">
          <Card className="p-4">
            <h3 className="font-bold mb-3">{t('ownerMembers.manualIssue')}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-1">
                <Label>{t('ownerMembers.customerPhone')}</Label>
                <Input value={issuePhone} onChange={(e) => setIssuePhone(e.target.value)} placeholder="01XXXXXXXXX" />
              </div>
              <div className="md:col-span-1">
                <Label>{t('ownerMembers.tier')}</Label>
                <select
                  value={issueTierId}
                  onChange={(e) => setIssueTierId(e.target.value)}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">{t('ownerMembers.selectTier')}</option>
                  {tiers.filter((tt) => tt.is_active).map((tt) => (
                    <option key={tt.id} value={tt.id}>{tt.name} ({tt.discount_percent}%)</option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-1 flex items-end">
                <Button onClick={() => handleIssue()} disabled={issueCard.isPending} className="w-full">
                  {issueCard.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : t('ownerMembers.issueCard')}
                </Button>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="font-bold mb-1">{t('ownerMembers.topSpenders')}</h3>
            <p className="text-xs text-muted-foreground mb-3">{t('ownerMembers.topSpendersHint')}</p>
            {topSpenders.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">{t('ownerMembers.noOrderData')}</p>
            ) : (
              <div className="space-y-2">
                {topSpenders.map((s, i) => {
                  const activeTiers = tiers.filter((tt) => tt.is_active);
                  return (
                    <div key={s.phone} className="flex items-center gap-3 p-2 rounded-lg bg-muted/40">
                      <span className="font-bold text-primary w-6">#{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm">{maskPhone(s.phone)}</p>
                        <p className="text-xs text-muted-foreground">৳{s.total.toFixed(0)} · {s.orders} {t('ownerMembers.orders')}</p>
                      </div>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button size="sm" disabled={issueCard.isPending || activeTiers.length === 0}>
                            {issueCard.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t('ownerMembers.issue')}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-56 p-2" align="end">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground px-2 py-1.5">{t('ownerMembers.whichTier')}</p>
                          {activeTiers.length === 0 ? (
                            <p className="text-xs text-muted-foreground p-2">{t('ownerMembers.addTierFirst')}</p>
                          ) : (
                            <div className="space-y-1">
                              {activeTiers.map((tt) => (
                                <button
                                  key={tt.id}
                                  onClick={() => quickIssue(s.phone, tt.id, tt.name)}
                                  className="w-full flex items-center gap-2.5 px-2 py-2 rounded-md hover:bg-muted transition text-left"
                                >
                                  <span
                                    className="w-7 h-7 rounded-full flex items-center justify-center text-white font-extrabold text-xs shrink-0"
                                    style={{ backgroundColor: tt.color }}
                                  >
                                    {tt.name.slice(0, 1).toUpperCase()}
                                  </span>
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold truncate">{tt.name}</p>
                                    <p className="text-[11px] text-muted-foreground">{tt.discount_percent}% {t('ownerMembers.discount')}</p>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}
                        </PopoverContent>
                      </Popover>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <h3 className="font-bold mb-3">{t('ownerMembers.issuedCards')} ({issued.filter((m) => m.is_active).length})</h3>
            {issued.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">{t('ownerMembers.noCardsIssued')}</p>
            ) : (
              <div className="space-y-2">
                {issued.map((m) => (
                  <div key={m.id} className={`flex items-center gap-3 p-2 rounded-lg ${m.is_active ? 'bg-muted/40' : 'bg-muted/20 opacity-60'}`}>
                    <div className="w-9 h-9 rounded-full flex items-center justify-center text-white font-bold text-xs" style={{ backgroundColor: tierColor_byId(m.tier_id) }}>
                      {tierName_byId(m.tier_id).slice(0, 1).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm">{maskPhone(m.customer_phone)} <span className="text-muted-foreground font-normal">· {tierName_byId(m.tier_id)}</span></p>
                      <p className="text-xs text-muted-foreground font-mono">{m.member_card_id}</p>
                    </div>
                    {m.is_active ? (
                      <Button variant="outline" size="sm" onClick={() => deactivate.mutate(m.id)}>{t('ownerMembers.deactivate')}</Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">{t('ownerMembers.inactive')}</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Memberships;
