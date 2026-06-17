import { useEffect, useState } from 'react';
import { Download, X, Share, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { usePWAInstall } from '@/hooks/usePWAInstall';

const SHOW_AFTER_MS = 20_000;
const SCROLL_THRESHOLD = 400;

export function InstallAppBanner({ brandColor = '#D6246E' }: { brandColor?: string }) {
  const { t } = useTranslation();
  const { available, canInstall, iosFallback, promptInstall, dismiss } = usePWAInstall();
  const [shouldShow, setShouldShow] = useState(false);
  const [iosOpen, setIosOpen] = useState(false);

  useEffect(() => {
    if (!available) return;
    let shown = false;
    const show = () => {
      if (shown) return;
      shown = true;
      setShouldShow(true);
    };
    const t = window.setTimeout(show, SHOW_AFTER_MS);
    const onScroll = () => {
      if (window.scrollY > SCROLL_THRESHOLD) show();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('scroll', onScroll);
    };
  }, [available]);

  if (!available || !shouldShow) return null;

  const handleInstall = async () => {
    if (canInstall) {
      await promptInstall();
    } else if (iosFallback) {
      setIosOpen(true);
    }
  };

  return (
    <>
      <div
        className="fixed bottom-0 inset-x-0 z-40 px-3 animate-in slide-in-from-bottom duration-300 pointer-events-none"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))' }}
      >
        <div
          className="pointer-events-auto mx-auto max-w-md rounded-2xl shadow-2xl text-white p-3 flex items-center gap-3"
          style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}dd)` }}
        >
          <div
            className="w-11 h-11 shrink-0 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center"
            aria-hidden
          >
            <Download className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-sm leading-tight">{t('installApp.title')}</div>
            <div className="text-xs opacity-90 leading-tight mt-0.5">
              {t('installApp.subtitle')}
            </div>
          </div>
          <Button
            size="sm"
            onClick={handleInstall}
            className="bg-white text-foreground hover:bg-white/90 font-semibold shrink-0"
            style={{ color: brandColor }}
          >
            {t('installApp.install')}
          </Button>
          <button
            onClick={() => {
              dismiss();
              setShouldShow(false);
            }}
            aria-label="Close"
            className="shrink-0 p-1 rounded-full hover:bg-white/15 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <Dialog open={iosOpen} onOpenChange={setIosOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('installApp.iosTitle')}</DialogTitle>
            <DialogDescription>
              {t('installApp.iosDesc')}
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-3 text-sm">
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-xs font-bold shrink-0">1</span>
              <span className="flex items-center gap-2">
                {t('installApp.iosStep1Pre')} <Share className="w-4 h-4 inline" /> <b>Share</b> {t('installApp.iosStep1Post')}
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-xs font-bold shrink-0">2</span>
              <span className="flex items-center gap-2">
                {t('installApp.iosStep2Pre')} <Plus className="w-4 h-4 inline" /> <b>Add to Home Screen</b> {t('installApp.iosStep2Post')}
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-muted flex items-center justify-center text-xs font-bold shrink-0">3</span>
              <span>{t('installApp.iosStep3')}</span>
            </li>
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
}
