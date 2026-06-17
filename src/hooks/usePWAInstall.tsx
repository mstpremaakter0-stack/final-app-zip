import { useEffect, useState, useCallback } from 'react';
import { useServiceEnabled } from '@/hooks/useServiceKillSwitches';

type BIPEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DISMISS_KEY = 'pwa_install_dismissed_at';
const DISMISS_DAYS = 7;

function isInIframe() {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function isPreviewHost() {
  const h = window.location.hostname;
  // Block ONLY in-editor sandbox preview — NOT published *.lovable.app sites,
  // otherwise install button never works for real users.
  return h === 'localhost' || h === '127.0.0.1' || h.includes('id-preview--') || h.includes('lovableproject.com');
}

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    // @ts-ignore iOS Safari
    window.navigator.standalone === true
  );
}

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
}

function isDismissedRecently() {
  try {
    const v = localStorage.getItem(DISMISS_KEY);
    if (!v) return false;
    const ts = parseInt(v, 10);
    if (!ts) return false;
    return Date.now() - ts < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

export function usePWAInstall() {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [iosFallback, setIosFallback] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const pwaEnabled = useServiceEnabled('pwa_install');

  useEffect(() => {
    if (!pwaEnabled) return;
    if (isInIframe() || isPreviewHost()) return;
    if (isStandalone()) {
      setInstalled(true);
      return;
    }
    if (isDismissedRecently()) {
      setDismissed(true);
      return;
    }

    const onBIP = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
      setCanInstall(true);
    };
    const onInstalled = () => {
      setInstalled(true);
      setCanInstall(false);
      setDeferred(null);
    };

    window.addEventListener('beforeinstallprompt', onBIP);
    window.addEventListener('appinstalled', onInstalled);

    if (isIOS() && !isStandalone()) {
      setIosFallback(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBIP);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [pwaEnabled]);

  const promptInstall = useCallback(async () => {
    if (!deferred) return 'unavailable' as const;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    setDeferred(null);
    setCanInstall(false);
    if (choice.outcome === 'dismissed') dismiss();
    return choice.outcome;
  }, [deferred]);

  const dismiss = useCallback(() => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
    setDismissed(true);
  }, []);

  const available = pwaEnabled && !installed && !dismissed && (canInstall || iosFallback);

  return { available, canInstall, iosFallback, installed, promptInstall, dismiss };
}
