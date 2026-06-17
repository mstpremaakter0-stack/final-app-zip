import { forwardRef } from 'react';
import { Utensils, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

interface Props {
  open: boolean;
  restaurantName: string;
  brandColor: string;
  onChoose: (type: 'dine_in' | 'takeaway') => void;
  onClose?: () => void;
}

export const OrderTypeModal = forwardRef<HTMLDivElement, Props>(
  ({ open, restaurantName, brandColor, onChoose, onClose }, ref) => {
    const { t } = useTranslation();
    return (
      <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
        <DialogContent
          ref={ref}
          className="max-w-sm rounded-3xl p-0 overflow-hidden border-0"
        >
          <div
            className="px-6 pt-6 pb-4 text-white"
            style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}cc)` }}
          >
            <DialogTitle className="text-xl font-extrabold">{t('customer.chooseOrderTypeTitle')}</DialogTitle>
            <DialogDescription className="text-white/90 text-sm mt-1">
              {t('customer.chooseOrderTypeDesc', { name: restaurantName })}
            </DialogDescription>
          </div>

          <div className="p-5 space-y-3">
            <button
              onClick={() => onChoose('dine_in')}
              className="w-full flex items-center gap-4 rounded-2xl border-2 border-border p-4 hover:border-[var(--brand)] hover:bg-[var(--brand)]/5 transition active:scale-[0.98] text-left"
              style={{ ['--brand' as string]: brandColor }}
            >
              <div
                className="w-14 h-14 rounded-2xl grid place-items-center shrink-0"
                style={{ backgroundColor: `${brandColor}20`, color: brandColor }}
              >
                <Utensils className="w-7 h-7" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-extrabold text-base">{t('customer.dineInOption')}</p>
                <p className="text-xs text-muted-foreground">{t('customer.dineInDesc')}</p>
              </div>
            </button>

            <button
              onClick={() => onChoose('takeaway')}
              className="w-full flex items-center gap-4 rounded-2xl border-2 border-border p-4 hover:border-[var(--brand)] hover:bg-[var(--brand)]/5 transition active:scale-[0.98] text-left"
              style={{ ['--brand' as string]: brandColor }}
            >
              <div
                className="w-14 h-14 rounded-2xl grid place-items-center shrink-0"
                style={{ backgroundColor: `${brandColor}20`, color: brandColor }}
              >
                <ShoppingBag className="w-7 h-7" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-extrabold text-base">{t('customer.takeawayOption')}</p>
                <p className="text-xs text-muted-foreground">{t('customer.takeawayDesc')}</p>
              </div>
            </button>

            <p className="text-[10px] text-muted-foreground text-center pt-1">
              {t('customer.changeFromCart')}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    );
  }
);

OrderTypeModal.displayName = 'OrderTypeModal';
