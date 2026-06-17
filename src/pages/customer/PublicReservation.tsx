import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Calendar, CheckCircle2, ArrowLeft, Loader2, Clock, Phone, ShoppingBag, Hourglass, Info } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { imgBanner } from '@/lib/imageTransform';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useCreateReservation } from '@/hooks/useReservations';
import { getDeviceId } from '@/lib/customerDevice';
import { toast } from '@/hooks/use-toast';

const PublicReservation = () => {
  const { t } = useTranslation();
  const { slug } = useParams<{ slug: string }>();
  const create = useCreateReservation();

  const { data: restaurant, isLoading } = useQuery({
    queryKey: ['restaurant-public', slug],
    enabled: !!slug,
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('restaurants_public')
        .select('id, name, slug, primary_color, banner_url, logo_url, reservation_enabled, reservation_advance_amount, reservation_min_lead_hours, phone, preorder_enabled')
        .eq('slug', slug!)
        .maybeSingle();
      if (!data) return null;
      const { data: pay } = await (supabase as any).rpc('get_restaurant_payment_info', { _slug: slug });
      const payInfo = Array.isArray(pay) ? pay[0] : pay;
      return { ...data, bkash_number: payInfo?.bkash_number ?? null, nagad_number: payInfo?.nagad_number ?? null } as any;
    },
  });

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [notes, setNotes] = useState('');
  const [trxId, setTrxId] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [success, setSuccess] = useState<{ id: string } | null>(null);

  if (isLoading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  if (!restaurant) return <div className="min-h-screen flex items-center justify-center text-muted-foreground">{t('customer.restaurantNotFound')}</div>;
  if (!restaurant.reservation_enabled) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="max-w-md w-full p-6 text-center space-y-4">
          <Clock className="w-14 h-14 mx-auto text-muted-foreground" />
          <h1 className="text-xl font-extrabold">{t('reservation.closed')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('reservation.closedDesc')}
          </p>
          <div className="flex flex-col gap-2">
            <Link to={`/r/${slug}/t/1`}>
              <Button className="w-full" style={{ background: restaurant.primary_color || '#D6246E' }}>
                {t('reservation.viewMenu')}
              </Button>
            </Link>
            <Link to={`/r/${slug}/t/1`}>
              <Button variant="outline" className="w-full">
                <ArrowLeft className="w-4 h-4 mr-2" /> {t('reservation.back')}
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const advance = Number(restaurant.reservation_advance_amount || 0);
  const requiresPayment = advance > 0;
  const brandColor = restaurant.primary_color || '#D6246E';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || phone.length < 10 || !date || !time) {
      toast({ title: t('customer.fillAllFields'), variant: 'destructive' });
      return;
    }
    const scheduledAt = new Date(`${date}T${time}:00`);
    const minLeadMs = restaurant.reservation_min_lead_hours * 60 * 60 * 1000;
    if (scheduledAt.getTime() - Date.now() < minLeadMs) {
      toast({ title: t('customer.minLeadHours', { hours: restaurant.reservation_min_lead_hours }), variant: 'destructive' });
      return;
    }
    if (requiresPayment && (!trxId.trim() || senderNumber.length < 10)) {
      toast({ title: t('customer.paymentInfoNeeded'), variant: 'destructive' });
      return;
    }

    try {
      const { sanitizeName, sanitizePhone, sanitizeText } = await import('@/lib/sanitize');
      const result = await create.mutateAsync({
        restaurant_id: restaurant.id,
        customer_name: sanitizeName(name),
        customer_phone: sanitizePhone(phone),
        party_size: partySize,
        scheduled_at: scheduledAt.toISOString(),
        notes: notes ? sanitizeText(notes, 300) : undefined,
        advance_amount: advance,
        advance_paid: requiresPayment ? true : false,
        payment_method: requiresPayment ? 'bkash' : undefined,
        payment_trx_id: requiresPayment ? trxId : undefined,
        payment_sender_number: requiresPayment ? senderNumber : undefined,
        device_id: getDeviceId(),
      });
      setSuccess({ id: result.id });
    } catch (e: any) {
      toast({ title: t('customer.bookingFailed'), description: e.message, variant: 'destructive' });
    }
  };

  if (success) {
    const restaurantPhone = (restaurant as any).phone;
    const preorderOn = (restaurant as any).preorder_enabled;
    return (
      <div className="min-h-screen bg-background p-4 flex items-center justify-center">
        <Card className="max-w-md w-full p-6 space-y-4">
          <div className="text-center space-y-2">
            <CheckCircle2 className="w-16 h-16 mx-auto text-green-600" />
            <h1 className="text-2xl font-extrabold">{t('reservation.successTitle')}</h1>
            <p className="text-sm text-muted-foreground">
              ID: <span className="font-mono font-bold">#{success.id.slice(0, 8).toUpperCase()}</span>
            </p>
          </div>

          {/* Status pill */}
          <Card className="p-3 bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800">
            <div className="flex gap-2 items-start">
              <Hourglass className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
              <div className="text-sm">
                <p className="font-bold text-amber-900 dark:text-amber-200">{t('reservation.waitingTitle')}</p>
                <p className="text-xs text-amber-800 dark:text-amber-300 mt-1">
                  {requiresPayment ? t('reservation.waitingWithPay') : t('reservation.waitingNoPay')}
                </p>
              </div>
            </div>
          </Card>

          {/* Booking summary */}
          <Card className="p-3 bg-secondary/30 text-sm space-y-1">
            <p>👤 <strong>{name}</strong> · {partySize} {t('customer.people')}</p>
            <p>📅 {new Date(`${date}T${time}`).toLocaleString()}</p>
            <p>📞 {phone}</p>
            {requiresPayment && <p>💰 Advance: ৳{advance} (TRX: {trxId})</p>}
            {notes && <p className="text-muted-foreground">📝 {notes}</p>}
          </Card>

          {/* What to do next */}
          <Card className="p-3 bg-primary/5 border-primary/20">
            <div className="flex gap-2 items-start">
              <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold">{t('reservation.nextStepsTitle')}</p>
                <ul className="list-disc list-inside space-y-0.5 text-muted-foreground">
                  <li>{t('reservation.nextStep1')}</li>
                  <li>{t('reservation.nextStep2')}</li>
                  <li>{t('reservation.nextStep3')}</li>
                </ul>
              </div>
            </div>
          </Card>

          {/* Action buttons */}
          <div className="space-y-2">
            {restaurantPhone && (
              <a href={`tel:${restaurantPhone}`}>
                <Button variant="outline" className="w-full gap-2">
                  <Phone className="w-4 h-4" /> {t('reservation.callRestaurant')}
                </Button>
              </a>
            )}
            {preorderOn && (
              <Link to={`/r/${slug}/preorder`}>
                <Button className="w-full gap-2" style={{ background: brandColor }}>
                  <ShoppingBag className="w-4 h-4" /> {t('reservation.preorderNow')}
                </Button>
              </Link>
            )}
            <Link to={`/r/${slug}/t/1`}>
              <Button variant={preorderOn ? 'ghost' : 'default'} className="w-full" style={!preorderOn ? { background: brandColor } : undefined}>
                {t('customer.viewMenu')}
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="h-32 relative" style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}cc)` }}>
        {restaurant.banner_url && <img src={imgBanner(restaurant.banner_url)} alt={restaurant.name} loading="lazy" className="w-full h-full object-cover opacity-40" />}
        <Link to={`/r/${slug}/t/1`} className="absolute top-3 left-3 bg-background/80 backdrop-blur p-2 rounded-full">
          <ArrowLeft className="w-5 h-5" />
        </Link>
      </div>
      <div className="max-w-md mx-auto p-4 -mt-8 relative">
        <Card className="p-5 space-y-4">
          <div>
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <Calendar className="w-5 h-5" style={{ color: brandColor }} /> {t('customer.bookTableTitle')}
            </h1>
            <p className="text-sm text-muted-foreground">{restaurant.name}</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <Label>{t('customer.yourNameLabel')}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('customer.yourNamePh')} required />
            </div>
            <div>
              <Label>{t('customer.mobileLabel')}</Label>
              <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))} placeholder="01XXXXXXXXX" required />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>{t('customer.dateLabel')}</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} min={new Date().toISOString().split('T')[0]} required />
              </div>
              <div>
                <Label>{t('customer.timeLabel')}</Label>
                <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} required />
              </div>
            </div>
            <div>
              <Label>{t('customer.partyLabel')}</Label>
              <Input type="number" min={1} max={50} value={partySize} onChange={(e) => setPartySize(Number(e.target.value) || 1)} required />
            </div>
            <div>
              <Label>{t('customer.specialRequest')}</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('customer.specialRequestPh')} rows={2} />
            </div>

            {requiresPayment && (
              <Card className="p-3 bg-primary/5 border-primary/30 space-y-2">
                <p className="text-sm font-bold flex items-center gap-2">
                  💰 {t('customer.advanceTitle', { amount: advance })}
                </p>
                <p className="text-xs">
                  {t('customer.advanceInstructions', { amount: advance, number: restaurant.bkash_number || 'XXXXXXXXXXX' })}
                </p>
                <Input value={trxId} onChange={(e) => setTrxId(e.target.value)} placeholder={t('customer.trxPh')} required={requiresPayment} />
                <Input value={senderNumber} onChange={(e) => setSenderNumber(e.target.value.replace(/\D/g, '').slice(0, 11))} placeholder={t('customer.senderPh')} required={requiresPayment} />
              </Card>
            )}

            <Button type="submit" className="w-full" style={{ background: brandColor }} disabled={create.isPending}>
              {create.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : (requiresPayment ? t('customer.bookWithPayment', { amount: advance }) : t('customer.bookNow'))}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
};

export default PublicReservation;
