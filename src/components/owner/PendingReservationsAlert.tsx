import { Link } from 'react-router-dom';
import { Bell, ArrowRight, Calendar, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useReservations } from '@/hooks/useReservations';

interface Props {
  restaurantId: string | undefined;
}

/**
 * Dashboard banner: shows pending reservations awaiting owner confirmation.
 * Mirrors PendingOrdersAlert UX so owners see a familiar "X waiting — confirm"
 * card. Clicking the button takes the owner to /owner/bookings to confirm.
 */
export const PendingReservationsAlert = ({ restaurantId }: Props) => {
  const { t, i18n } = useTranslation();
  const { data: reservations = [] } = useReservations(restaurantId, ['pending']);

  if (reservations.length === 0) return null;
  const locale = i18n.language === 'bn' ? 'bn-BD' : 'en-GB';

  return (
    <Card className="p-4 mb-4 border-2 border-primary bg-primary/5 animate-in fade-in">
      <div className="flex items-center gap-2 mb-3">
        <Bell className="w-5 h-5 text-primary animate-pulse" />
        <h3 className="font-extrabold text-primary">
          🔔 {reservations.length} {t('ownerComp.pendingReservationsTitle', 'নতুন বুকিং — confirm করুন')}
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 mb-3">
        {reservations.slice(0, 6).map((r) => (
          <div key={r.id} className="bg-background rounded-lg p-3 border border-primary/30">
            <p className="font-bold text-base truncate flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-primary shrink-0" />
              {r.customer_name}
            </p>
            <p className="text-xs text-muted-foreground truncate flex items-center gap-1">
              <Users className="w-3 h-3" /> {r.party_size} জন
            </p>
            <p className="text-xs font-bold mt-1 tabular-nums">
              {new Date(r.scheduled_at).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })}
            </p>
            {Number(r.advance_amount) > 0 && (
              <p className="text-[10px] text-green-700 dark:text-green-400 mt-0.5">
                ✓ Advance ৳{Number(r.advance_amount).toFixed(0)}
              </p>
            )}
          </div>
        ))}
      </div>

      {reservations.length > 6 && (
        <p className="text-[11px] text-muted-foreground pl-1 mb-3">
          +{reservations.length - 6} আরো বুকিং
        </p>
      )}

      <Link to="/owner/bookings" className="inline-block">
        <Button size="sm" className="gap-1.5 font-bold">
          Bookings page-এ যান <ArrowRight className="w-3.5 h-3.5" />
        </Button>
      </Link>
    </Card>
  );
};
