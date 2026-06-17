import { useState } from 'react';
import { Smartphone, X, RefreshCw, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

interface Props {
  /** Optional table number (defaults to 1) */
  tableNumber?: number;
  /** Render as compact icon button */
  compact?: boolean;
}

/**
 * Owner-facing live preview of the customer menu inside a phone frame iframe.
 * Lets owner scroll & interact like a real customer.
 */
export const CustomerMenuPreview = ({ tableNumber = 1, compact = false }: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const { data: restaurant } = useOwnerRestaurant();

  // Make sure at least one table exists for preview
  const { data: firstTable } = useQuery({
    queryKey: ['preview-first-table', restaurant?.id],
    enabled: !!restaurant?.id && open,
    queryFn: async () => {
      const { data } = await supabase
        .from('restaurant_tables')
        .select('table_number')
        .eq('restaurant_id', restaurant!.id)
        .order('table_number', { ascending: true })
        .limit(1)
        .maybeSingle();
      return data?.table_number ?? tableNumber;
    },
  });

  const tNum = firstTable ?? tableNumber;
  const url = restaurant?.slug ? `/r/${restaurant.slug}/t/${tNum}?preview=1` : null;

  return (
    <>
      <Button
        size={compact ? 'sm' : 'default'}
        variant="outline"
        onClick={() => setOpen(true)}
        className="gap-2"
        disabled={!restaurant?.slug}
      >
        <Smartphone className="w-4 h-4" />
        {compact ? '' : t('ownerComp.previewMenu')}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md p-0 gap-0 bg-transparent border-0 shadow-none">
          <DialogHeader className="sr-only">
            <DialogTitle>{t('ownerComp.previewMenu')}</DialogTitle>
          </DialogHeader>

          <div className="bg-card rounded-2xl overflow-hidden border border-border shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-2.5 bg-muted/40 border-b border-border">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Smartphone className="w-4 h-4 text-primary" />
                {t('ownerComp.customerView', { n: tNum })}
              </div>
              <div className="flex items-center gap-1">
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setReloadKey((k) => k + 1)} title={t('ownerComp.reload')}>
                  <RefreshCw className="w-4 h-4" />
                </Button>
                {url && (
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => window.open(url, '_blank')} title={t('ownerComp.openNewTab')}>
                    <ExternalLink className="w-4 h-4" />
                  </Button>
                )}
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setOpen(false)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Phone frame */}
            <div className="bg-neutral-900 p-3">
              <div className="relative mx-auto rounded-[2rem] overflow-hidden bg-background border-[6px] border-neutral-800" style={{ width: 360, height: 640 }}>
                {/* Notch */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-24 h-5 bg-neutral-800 rounded-b-2xl z-10" />
                {url ? (
                  <iframe
                    key={reloadKey}
                    src={url}
                    title="Customer menu preview"
                    className="w-full h-full border-0"
                  />
                ) : (
                  <div className="flex items-center justify-center h-full text-sm text-muted-foreground p-4 text-center">
                    {t('ownerComp.previewSlugMissing')}
                  </div>
                )}
              </div>
            </div>

            <p className="text-xs text-muted-foreground text-center px-4 py-2 border-t border-border">
              {t('ownerComp.previewHelp')}
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
