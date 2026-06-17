import { useState, useEffect } from 'react';
import { Calendar, Phone, Users, Clock, CheckCircle2, XCircle, UserCheck, Loader2, QrCode, Copy } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useReservations, useUpdateReservationStatus, ReservationStatus, Reservation } from '@/hooks/useReservations';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { getBestPublicOrigin } from '@/lib/publicUrl';
import { NewReservationNotifier } from '@/components/owner/NewReservationNotifier';

const STATUS_COLOR: Record<ReservationStatus, string> = {
  pending: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  confirmed: 'bg-primary/10 text-primary',
  seated: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  no_show: 'bg-destructive/10 text-destructive',
  cancelled: 'bg-secondary text-secondary-foreground',
};

const Reservations = () => {
  const { t, i18n } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const [tab, setTab] = useState<'upcoming' | 'past' | 'all'>('upcoming');
  const [visible, setVisible] = useState(10);
  useEffect(() => { setVisible(10); }, [tab]);
  const filters: Record<typeof tab, ReservationStatus[] | undefined> = {
    upcoming: ['pending', 'confirmed'],
    past: ['seated', 'no_show', 'cancelled'],
    all: undefined,
  };
  const { data: reservations = [], isLoading } = useReservations(restaurant?.id, filters[tab]);
  const update = useUpdateReservationStatus(restaurant?.id);
  const [qrOpen, setQrOpen] = useState(false);
  const reserveUrl = restaurant ? `${getBestPublicOrigin((restaurant as any).custom_domain)}/r/${restaurant.slug}/reserve` : '';

  const STATUS_LABEL: Record<ReservationStatus, string> = {
    pending: t('ownerReservations.statusPending'),
    confirmed: t('ownerReservations.statusConfirmed'),
    seated: t('ownerReservations.statusSeated'),
    no_show: t('ownerReservations.statusNoShow'),
    cancelled: t('ownerReservations.statusCancelled'),
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(reserveUrl);
    toast({ title: t('ownerReservations.linkCopied') });
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <NewReservationNotifier restaurantId={restaurant?.id} />
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <Calendar className="w-6 h-6 text-primary" />
          {t('ownerReservations.title')}
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t('ownerReservations.subtitle')}
        </p>
      </div>

      <Card className="p-3 bg-primary/5 border-primary/20">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold mb-1">{t('ownerReservations.yourLink')}</p>
            <code className="bg-secondary px-2 py-0.5 rounded text-[11px] break-all">{reserveUrl}</code>
            <p className="text-[10px] text-muted-foreground mt-1">{t('ownerReservations.linkHint')}</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={copyLink} className="gap-1"><Copy className="w-3 h-3" /> {t('ownerReservations.copy')}</Button>
            <Button size="sm" onClick={() => setQrOpen(true)} className="gap-1"><QrCode className="w-3 h-3" /> {t('ownerReservations.showQr')}</Button>
          </div>
        </div>
      </Card>

      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-center">{t('ownerReservations.qrTitle')}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-3 p-4">
            <div className="p-4 bg-white rounded-xl">
              <QRCodeSVG value={reserveUrl} size={220} level="M" />
            </div>
            <p className="text-sm font-bold text-center">{restaurant?.name}</p>
            <p className="text-xs text-muted-foreground text-center break-all">{reserveUrl}</p>
            <Button onClick={copyLink} variant="outline" className="w-full gap-1"><Copy className="w-3 h-3" /> {t('ownerReservations.copyLinkBtn')}</Button>
            <p className="text-[10px] text-muted-foreground text-center">{t('ownerReservations.qrPrintHint')}</p>
          </div>
        </DialogContent>
      </Dialog>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="upcoming">{t('ownerReservations.tabUpcoming')}</TabsTrigger>
          <TabsTrigger value="past">{t('ownerReservations.tabPast')}</TabsTrigger>
          <TabsTrigger value="all">{t('ownerReservations.tabAll')}</TabsTrigger>
        </TabsList>

        <TabsContent value={tab} className="mt-4 space-y-2">
          {isLoading && <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />}
          {!isLoading && reservations.length === 0 && (
            <Card className="p-8 text-center">
              <Calendar className="w-12 h-12 mx-auto text-muted-foreground/40" />
              <p className="font-semibold mt-3">{t('ownerReservations.noReservations')}</p>
            </Card>
          )}
          {reservations.slice(0, visible).map((r) => (
            <ReservationCard
              key={r.id}
              reservation={r}
              statusLabels={STATUS_LABEL}
              locale={i18n.language === 'bn' ? 'bn-BD' : 'en-GB'}
              onUpdate={(status) => update.mutate({ id: r.id, status })}
              updating={update.isPending}
            />
          ))}
          {reservations.length > visible && (
            <div className="pt-2 flex justify-center">
              <Button variant="outline" size="sm" onClick={() => setVisible((v) => v + 10)}>
                {t('common.seeMore')} ({reservations.length - visible})
              </Button>
            </div>
          )}
          {visible > 10 && reservations.length <= visible && (
            <div className="pt-2 flex justify-center">
              <Button variant="ghost" size="sm" onClick={() => setVisible(10)}>
                {t('common.seeLess')}
              </Button>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

const STATUS_BORDER: Record<ReservationStatus, string> = {
  pending: 'border-l-4 border-l-amber-500',
  confirmed: 'border-l-4 border-l-primary',
  seated: 'border-l-4 border-l-green-500',
  no_show: 'border-l-4 border-l-destructive',
  cancelled: 'border-l-4 border-l-muted-foreground/40',
};

const ReservationCard = ({
  reservation: r, onUpdate, updating, statusLabels, locale,
}: {
  reservation: Reservation;
  onUpdate: (s: ReservationStatus) => void;
  updating: boolean;
  statusLabels: Record<ReservationStatus, string>;
  locale: string;
}) => {
  const { t } = useTranslation();
  const dt = new Date(r.scheduled_at);
  const isPast = dt < new Date();

  return (
    <Card className={cn('p-4 transition-all hover:shadow-md', STATUS_BORDER[r.status])}>
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <h3 className="font-bold text-base truncate">{r.customer_name}</h3>
            <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', STATUS_COLOR[r.status])}>
              {statusLabels[r.status]}
            </span>
            {r.advance_paid && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                ৳{r.advance_amount} {t('ownerReservations.advancePaid')}
              </span>
            )}
          </div>

          {/* Info grid — dashboard-like boxed cells */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
            <div className="bg-secondary/50 rounded-lg p-2 flex items-center gap-2 min-w-0">
              <Calendar className="w-4 h-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground leading-none">{t('ownerReservations.tabUpcoming')}</p>
                <p className="text-xs font-semibold truncate">{dt.toLocaleDateString(locale)}</p>
              </div>
            </div>
            <div className="bg-secondary/50 rounded-lg p-2 flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground leading-none">Time</p>
                <p className="text-xs font-semibold truncate">{dt.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
            </div>
            <div className="bg-secondary/50 rounded-lg p-2 flex items-center gap-2 min-w-0">
              <Users className="w-4 h-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground leading-none">{t('ownerReservations.people')}</p>
                <p className="text-xs font-semibold truncate">{r.party_size}</p>
              </div>
            </div>
            <div className="bg-secondary/50 rounded-lg p-2 flex items-center gap-2 min-w-0">
              <Phone className="w-4 h-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] text-muted-foreground leading-none">Phone</p>
                <p className="text-xs font-semibold truncate">{r.customer_phone}</p>
              </div>
            </div>
          </div>

          {r.notes && <p className="text-xs text-muted-foreground mt-3 bg-muted/40 rounded-md p-2">📝 {r.notes}</p>}
          {r.payment_trx_id && <p className="text-[10px] text-muted-foreground mt-1">TRX: {r.payment_trx_id}</p>}
        </div>
      </div>

      {(r.status === 'pending' || r.status === 'confirmed') && (
        <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t">
          {r.status === 'pending' && (
            <Button size="sm" onClick={() => onUpdate('confirmed')} disabled={updating} className="gap-1">
              <CheckCircle2 className="w-3 h-3" /> {t('ownerReservations.confirm')}
            </Button>
          )}
          {!isPast && (
            <Button size="sm" variant="outline" onClick={() => onUpdate('seated')} disabled={updating} className="gap-1">
              <UserCheck className="w-3 h-3" /> {t('ownerReservations.seated')}
            </Button>
          )}
          {isPast && r.status === 'confirmed' && (
            <Button size="sm" variant="outline" onClick={() => onUpdate('no_show')} disabled={updating} className="gap-1">
              <XCircle className="w-3 h-3" /> {t('ownerReservations.noShow')}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => onUpdate('cancelled')} disabled={updating} className="gap-1 text-destructive">
            <XCircle className="w-3 h-3" /> {t('ownerReservations.cancel')}
          </Button>
        </div>
      )}
    </Card>
  );
};

export default Reservations;
