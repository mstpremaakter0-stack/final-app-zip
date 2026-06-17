import { useState } from 'react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useStaffList, useStaffMutations, useStaffPerformance, useAttendance, StaffRole } from '@/hooks/useStaff';
import { useStaffTipWallets } from '@/hooks/useStaffTips';
import { useRestaurantTier } from '@/hooks/useRestaurantTier';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { UpgradePrompt } from '@/components/UpgradePrompt';
import { toast } from '@/hooks/use-toast';
import { Plus, Trash2, Clock, TrendingUp, Users, KeyRound, Pencil, Copy, UserPlus, Eye, EyeOff, ChefHat } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getBestPublicOrigin } from '@/lib/publicUrl';

const ROLE_LABEL: Record<StaffRole, string> = {
  waiter: '🍽️ Waiter', chef: '👨‍🍳 Chef', manager: '👔 Manager',
  cashier: '💳 Cashier', cleaner: '🧹 Cleaner', other: '👤 Other',
};

const ROLE_BADGE: Record<StaffRole, string> = {
  waiter: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  chef: 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30',
  manager: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  cashier: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  cleaner: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
  other: 'bg-muted text-muted-foreground border-border',
};

export default function StaffPage() {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { tier, hasFeature, isLoading } = useRestaurantTier(restaurant?.id);
  const { data: staff = [] } = useStaffList(restaurant?.id);
  const { data: perf = [] } = useStaffPerformance(restaurant?.id, 30);
  const { data: tipWallets = [] } = useStaffTipWallets(restaurant?.id);
  const tipMap = new Map(tipWallets.map((w) => [w.staff_id, w]));
  const { data: attendance = [] } = useAttendance(restaurant?.id, 7);
  const { create, update, remove } = useStaffMutations(restaurant?.id);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', pin_code: '', staff_role: 'waiter' as StaffRole, hourly_rate: 0 });
  const [editPin, setEditPin] = useState<{ id: string; name: string; pin: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [revealedPins, setRevealedPins] = useState<Set<string>>(new Set());
  const togglePin = (id: string) => setRevealedPins((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  if (isLoading) return <div className="p-6 text-muted-foreground">{t('ownerStaff.loading')}</div>;
  if (!hasFeature('staff_management' as any)) {
    return (
      <div className="p-6">
        <UpgradePrompt open onClose={() => window.history.back()} feature={'staff_management' as any} currentTier={tier} />
      </div>
    );
  }

  const handleAdd = async () => {
    if (!restaurant?.id) {
      toast({ title: t('ownerStaff.errRestaurant'), variant: 'destructive' });
      return;
    }
    if (!form.name.trim()) {
      toast({ title: t('ownerStaff.errName'), variant: 'destructive' });
      return;
    }
    if (!form.pin_code || form.pin_code.length < 4 || form.pin_code.length > 6) {
      toast({ title: t('ownerStaff.errPin'), description: t('ownerStaff.errPinLen'), variant: 'destructive' });
      return;
    }
    if (staff.some((s) => s.pin_code === form.pin_code)) {
      toast({ title: t('ownerStaff.errPinDup'), description: t('ownerStaff.errPinDupHint'), variant: 'destructive' });
      return;
    }
    const rate = Number.isFinite(form.hourly_rate) ? form.hourly_rate : 0;
    try {
      await create.mutateAsync({
        name: form.name.trim(),
        phone: form.phone.trim(),
        pin_code: form.pin_code,
        staff_role: form.staff_role,
        hourly_rate: rate,
      } as any);
      toast({ title: t('ownerStaff.addedToast', { name: form.name }), description: t('ownerStaff.addedToastDesc', { pin: form.pin_code }) });
      setForm({ name: '', phone: '', pin_code: '', staff_role: 'waiter', hourly_rate: 0 });
      setOpen(false);
    } catch (e: any) {
      console.error('[StaffPage] add staff failed:', e);
    }
  };

  const dashboardUrl = restaurant?.slug
    ? `${getBestPublicOrigin((restaurant as any).custom_domain)}/staff/login/${restaurant.slug}`
    : `${getBestPublicOrigin()}/staff/login`;

  const kitchenUrl = restaurant?.slug
    ? `${getBestPublicOrigin((restaurant as any).custom_domain)}/kitchen-login/${restaurant.slug}`
    : `${getBestPublicOrigin()}/kitchen-login`;

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(dashboardUrl);
      toast({ title: t('ownerStaff.urlCopied') });
    } catch {
      toast({ title: t('ownerStaff.copyFailed'), variant: 'destructive' });
    }
  };

  const copyKitchenUrl = async () => {
    try {
      await navigator.clipboard.writeText(kitchenUrl);
      toast({ title: t('ownerStaff.kitchenUrlCopied') });
    } catch {
      toast({ title: t('ownerStaff.copyFailed'), variant: 'destructive' });
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      {/* Header */}
      <div className="space-y-3">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold flex items-center gap-2">
            <Users className="w-5 h-5 md:w-6 md:h-6 text-primary" /> {t('owner.staffTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('ownerStaff.subtitle')}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Link to={restaurant?.slug ? `/staff/login/${restaurant.slug}` : '/staff/login'} target="_blank" className="w-full sm:w-auto">
            <Button variant="outline" size="sm" className="gap-1 w-full sm:w-auto">
              <KeyRound className="w-4 h-4" /> {t('ownerStaff.loginPage')}
            </Button>
          </Link>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="gap-1 w-full sm:w-auto"><Plus className="w-4 h-4" /> {t('ownerStaff.addStaff')}</Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>{t('ownerStaff.addStaffMember')}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>{t('ownerStaff.name')} *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><Label>{t('ownerStaff.phone')}</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
                <div>
                  <Label>{t('ownerStaff.jobRole')}</Label>
                  <Select value={form.staff_role} onValueChange={(v: StaffRole) => setForm({ ...form, staff_role: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(ROLE_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t('ownerStaff.pinLabel')}</Label>
                  <Input
                    maxLength={6}
                    inputMode="numeric"
                    value={form.pin_code}
                    onChange={(e) => setForm({ ...form, pin_code: e.target.value.replace(/\D/g, '') })}
                    placeholder={t('ownerStaff.pinPlaceholder')}
                  />
                </div>
                <div><Label>{t('ownerStaff.hourlyRate')}</Label><Input type="number" inputMode="numeric" value={form.hourly_rate || ''} onChange={(e) => setForm({ ...form, hourly_rate: e.target.value === '' ? 0 : Number(e.target.value) })} /></div>
                <p className="text-xs text-muted-foreground">{t('ownerStaff.pinHelp')}</p>
                <Button onClick={handleAdd} className="w-full sticky bottom-0" disabled={create.isPending}>{t('ownerStaff.addStaff')}</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Login URL card */}
      <Card className="p-3 bg-primary/5 border-primary/20">
        <div className="flex items-start gap-3">
          <KeyRound className="w-5 h-5 text-primary mt-0.5 shrink-0" />
          <div className="text-sm space-y-2 flex-1 min-w-0">
            <p className="font-bold">{t('ownerStaff.loginUrlTitle')}</p>
            <code className="text-[11px] md:text-xs bg-background px-2 py-1.5 rounded block break-all leading-relaxed">{dashboardUrl}</code>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs text-muted-foreground">{t('ownerStaff.loginUrlHelp')}</p>
              <Button size="sm" variant="outline" onClick={copyUrl} className="gap-1 h-8">
                <Copy className="w-3.5 h-3.5" /> {t('ownerStaff.copyUrl')}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Kitchen Login URL card */}
      <Card className="p-3 bg-primary/5 border-primary/20">
        <div className="flex items-start gap-3">
          <ChefHat className="w-5 h-5 text-primary mt-0.5 shrink-0" />
          <div className="text-sm space-y-2 flex-1 min-w-0">
            <p className="font-bold">{t('ownerStaff.kitchenUrlTitle')}</p>
            <code className="text-[11px] md:text-xs bg-background px-2 py-1.5 rounded block break-all leading-relaxed">{kitchenUrl}</code>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-xs text-muted-foreground">{t('ownerStaff.kitchenUrlHelp')}</p>
              <Button size="sm" variant="outline" onClick={copyKitchenUrl} className="gap-1 h-8">
                <Copy className="w-3.5 h-3.5" /> {t('ownerStaff.copyUrl')}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Tabs defaultValue="staff">
        <TabsList className="w-full grid grid-cols-3 h-auto">
          <TabsTrigger value="staff" className="text-xs md:text-sm py-2">{t('ownerStaff.tabStaff')} ({staff.length})</TabsTrigger>
          <TabsTrigger value="performance" className="text-xs md:text-sm py-2">{t('ownerStaff.tabPerformance')}</TabsTrigger>
          <TabsTrigger value="attendance" className="text-xs md:text-sm py-2">{t('ownerStaff.tabAttendance')}</TabsTrigger>
        </TabsList>

        <TabsContent value="staff" className="space-y-2 mt-3">
          {staff.length === 0 ? (
            <Card className="p-8 text-center border-dashed">
              <UserPlus className="w-12 h-12 text-muted-foreground/40 mx-auto mb-2" />
              <p className="font-semibold mb-1">{t('ownerStaff.noStaffTitle')}</p>
              <p className="text-xs text-muted-foreground mb-4">{t('ownerStaff.noStaffHint')}</p>
              <Button onClick={() => setOpen(true)} size="sm" className="gap-1">
                <Plus className="w-4 h-4" /> {t('ownerStaff.addFirst')}
              </Button>
            </Card>
          ) : staff.map((s) => {
            const tipBal = tipMap.get(s.id);
            return (
              <Card key={s.id} className="p-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold truncate">{s.name}</p>
                      <Badge variant="outline" className={ROLE_BADGE[s.staff_role]}>{ROLE_LABEL[s.staff_role]}</Badge>
                      {!s.is_active && <Badge variant="destructive">{t('ownerStaff.inactive')}</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 break-words flex items-center gap-1.5 flex-wrap">
                      <span>{s.phone || t('ownerStaff.noPhone')}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        PIN: <span className="font-mono">{s.pin_code ? (revealedPins.has(s.id) ? s.pin_code : '••••') : '—'}</span>
                        {s.pin_code && (
                          <button
                            type="button"
                            onClick={() => togglePin(s.id)}
                            className="inline-flex items-center text-muted-foreground hover:text-foreground transition-colors"
                            aria-label={revealedPins.has(s.id) ? t('ownerStaff.hidePin') : t('ownerStaff.showPin')}
                          >
                            {revealedPins.has(s.id) ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </button>
                        )}
                      </span>
                      <span>· ৳{s.hourly_rate}{t('ownerStaff.perHr')}</span>
                    </p>
                    {tipBal && Number(tipBal.balance) > 0 && (
                      <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 max-w-full">
                        <span className="truncate">{t('ownerStaff.tipsDue', { amount: Number(tipBal.balance).toFixed(0) })}</span>
                        <span className="text-muted-foreground font-normal">{t('ownerStaff.tipsTotal', { amount: Number(tipBal.total_earned).toFixed(0) })}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 justify-end sm:justify-start shrink-0">
                    <Switch
                      checked={s.is_active}
                      onCheckedChange={(v) => update.mutate({ id: s.id, is_active: v })}
                    />
                    <Button size="icon" variant="ghost" className="h-10 w-10" onClick={() => setEditPin({ id: s.id, name: s.name, pin: s.pin_code || '' })} title={t('ownerStaff.editPin')}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-10 w-10" onClick={() => setDeleteTarget({ id: s.id, name: s.name })}>
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}

          <Dialog open={!!editPin} onOpenChange={(o) => !o && setEditPin(null)}>
            <DialogContent>
              <DialogHeader><DialogTitle>{t('ownerStaff.editPin')} — {editPin?.name}</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>{t('ownerStaff.newPinLabel')}</Label>
                  <Input
                    maxLength={6}
                    inputMode="numeric"
                    value={editPin?.pin ?? ''}
                    onChange={(e) => setEditPin(editPin ? { ...editPin, pin: e.target.value.replace(/\D/g, '') } : null)}
                    placeholder={t('ownerStaff.pinPlaceholder')}
                  />
                </div>
                <Button
                  className="w-full"
                  disabled={update.isPending || (!!editPin?.pin && (editPin.pin.length < 4 || editPin.pin.length > 6))}
                  onClick={async () => {
                    if (!editPin) return;
                    await update.mutateAsync({ id: editPin.id, pin_code: editPin.pin || null as any });
                    setEditPin(null);
                  }}
                >
                  {t('ownerStaff.savePin')}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </TabsContent>

        <TabsContent value="performance" className="space-y-2 mt-3">
          <p className="text-xs text-muted-foreground">{t('ownerStaff.last30')}</p>
          {perf.length === 0 && <p className="text-center text-muted-foreground py-8">{t('ownerStaff.noPerf')}</p>}
          {perf.map((p) => (
            <Card key={p.staff_id} className="p-3">
              <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                <p className="font-bold truncate">{p.name}</p>
                <Badge className={ROLE_BADGE[p.staff_role]} variant="outline">{ROLE_LABEL[p.staff_role]}</Badge>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                <div className="bg-muted/50 p-2 rounded"><p className="text-xs text-muted-foreground">{t('ownerStaff.orders')}</p><p className="font-bold">{p.total_orders}</p></div>
                <div className="bg-muted/50 p-2 rounded"><p className="text-xs text-muted-foreground">{t('ownerStaff.served')}</p><p className="font-bold">{p.served_orders}</p></div>
                <div className="bg-muted/50 p-2 rounded"><p className="text-xs text-muted-foreground">{t('ownerStaff.avgServe')}</p><p className="font-bold">{p.avg_serve_minutes?.toFixed(1) ?? '—'} min</p></div>
                <div className="bg-muted/50 p-2 rounded"><p className="text-xs text-muted-foreground">{t('ownerStaff.hours')}</p><p className="font-bold">{p.total_hours} hr</p></div>
              </div>
              <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                <span className="flex items-center gap-1"><TrendingUp className="w-3 h-3" /> ৳{Number(p.total_revenue).toLocaleString()} {t('ownerStaff.revenueLabel')}</span>
                <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {p.attendance_count} {t('ownerStaff.shifts')}</span>
              </div>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="attendance" className="space-y-1 mt-3">
          <p className="text-xs text-muted-foreground mb-2">{t('ownerStaff.last7')}</p>
          {attendance.length === 0 && <p className="text-center text-muted-foreground py-8">{t('ownerStaff.noCheckins')}</p>}
          {attendance.map((a) => {
            const s = staff.find((x) => x.id === a.staff_id);
            const dur = a.total_minutes ? `${Math.floor(a.total_minutes / 60)}h ${a.total_minutes % 60}m` : t('ownerStaff.active');
            return (
              <Card key={a.id} className="p-3 flex items-center justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm truncate">{s?.name ?? t('ownerStaff.unknown')}</p>
                  <p className="text-xs text-muted-foreground break-words">
                    {t('ownerStaff.in')}: {new Date(a.check_in_at).toLocaleString('en-GB')}
                    {a.check_out_at && ` · ${t('ownerStaff.out')}: ${new Date(a.check_out_at).toLocaleTimeString('en-GB')}`}
                  </p>
                </div>
                <Badge variant={a.check_out_at ? 'outline' : 'default'} className="shrink-0">{dur}</Badge>
              </Card>
            );
          })}
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('ownerStaff.removeTitle', { name: deleteTarget?.name ?? '' })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('ownerStaff.removeDesc')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('ownerStaff.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (deleteTarget) remove.mutate(deleteTarget.id);
                setDeleteTarget(null);
              }}
            >
              {t('ownerStaff.remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
