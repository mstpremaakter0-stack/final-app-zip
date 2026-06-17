import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X, Loader2, Check, RefreshCw, AlertCircle } from 'lucide-react';
import QRCode from 'qrcode';
// html2canvas-pro is dynamic-imported inside handleDownload below.
type Html2CanvasPro = typeof import('html2canvas-pro').default;
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { downloadCanvasAsPng } from '@/lib/receiptDownload';

const getSafeReceiptQrTarget = (appLink?: string | null) => {
  const trimmed = appLink?.trim();
  if (trimmed) {
    try {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
      const host = url.hostname.toLowerCase();
      const invalid = host === 'localhost' || host === '127.0.0.1';
      if (!invalid) return `${url.protocol}//${url.host}`;
    } catch {
      // fallback below
    }
  }
  return typeof window !== 'undefined' ? window.location.origin : '';
};

const unlockBodyInteractions = () => {
  if (typeof document === 'undefined') return undefined;

  const previousBodyPointerEvents = document.body.style.pointerEvents;
  const previousHtmlPointerEvents = document.documentElement.style.pointerEvents;

  document.body.style.pointerEvents = 'auto';
  document.documentElement.style.pointerEvents = 'auto';

  return () => {
    document.body.style.pointerEvents = previousBodyPointerEvents;
    document.documentElement.style.pointerEvents = previousHtmlPointerEvents;
  };
};

const cloneReceiptCardForExport = (node: HTMLDivElement) => {
  const host = document.createElement('div');
  host.setAttribute('data-receipt-export-host', 'true');
  Object.assign(host.style, {
    position: 'fixed',
    top: '0',
    left: '-20000px',
    width: `${node.offsetWidth}px`,
    height: `${node.offsetHeight}px`,
    overflow: 'hidden',
    pointerEvents: 'none',
    opacity: '1',
    zIndex: '-1',
    background: '#FFFFFF',
  });

  const clone = node.cloneNode(true) as HTMLDivElement;
  clone.style.margin = '0';
  clone.style.transform = 'none';
  clone.style.maxHeight = 'none';
  clone.style.overflow = 'hidden';
  host.appendChild(clone);
  document.body.appendChild(host);

  return {
    exportNode: clone,
    cleanup: () => host.remove(),
  };
};

interface InvoiceItem {
  name: string;
  quantity: number;
  price: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  orderId: string;
  customerName: string;
  customerPhone?: string | null;
  tableNumber: number;
  items: InvoiceItem[];
  total: number;
  discount?: number;
  loyaltyDiscount?: number;
  loyaltyOfferDiscount?: number;
  loyaltyPointsRedeemed?: number;
  tipAmount?: number;
  platformFee?: number;
  paymentMethod?: string;
  orderType?: string;
  restaurantName: string;
  restaurantLogo?: string | null;
  restaurantTagline?: string | null;
  restaurantAddress?: string | null;
  restaurantPhone?: string | null;
  restaurantVatNumber?: string | null;
  brandColor: string;
  appName: string;
  appTagline: string;
  appLink?: string | null;
  createdAt?: string;
}

/**
 * Compact 9:16 mobile-story style digital receipt — cute & shareable.
 * Fixed 360x640 card → exports clean ~720x1280 PNG.
 */
export const InvoiceModal = ({
  open,
  onClose,
  orderId,
  customerName,
  customerPhone,
  tableNumber,
  items,
  total,
  discount = 0,
  loyaltyDiscount = 0,
  loyaltyOfferDiscount = 0,
  loyaltyPointsRedeemed = 0,
  tipAmount = 0,
  platformFee = 0,
  paymentMethod,
  orderType,
  restaurantName,
  restaurantLogo,
  restaurantTagline,
  restaurantAddress,
  restaurantPhone,
  restaurantVatNumber,
  brandColor,
  appName,
  appTagline,
  appLink,
  createdAt,
}: Props) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [debugLog, setDebugLog] = useState<Array<{ t: string; msg: string; level: 'info' | 'ok' | 'err' }>>([]);
  const [showDebug, setShowDebug] = useState(false);

  const pushLog = (msg: string, level: 'info' | 'ok' | 'err' = 'info') => {
    const t = new Date().toLocaleTimeString('en-GB', { hour12: false });
    setDebugLog((prev) => [...prev.slice(-40), { t, msg, level }]);
    // eslint-disable-next-line no-console
    console[level === 'err' ? 'error' : 'log'](`[invoice-debug] ${msg}`);
  };

  const qrTarget = getSafeReceiptQrTarget(appLink);

  // Generate QR
  useEffect(() => {
    if (!open || !qrTarget) { setQrDataUrl(null); return; }
    QRCode.toDataURL(qrTarget, {
      margin: 1,
      width: 200,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    }).then(setQrDataUrl).catch(() => setQrDataUrl(null));
  }, [open, qrTarget]);

  // Preload logo to data URL → avoids CORS taint at canvas time
  useEffect(() => {
    if (!open || !restaurantLogo) {
      setLogoDataUrl(null);
      setLogoFailed(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(restaurantLogo, { mode: 'cors' });
        if (!res.ok) throw new Error('logo fetch failed');
        const blob = await res.blob();
        const reader = new FileReader();
        reader.onloadend = () => {
          if (!cancelled) {
            setLogoDataUrl(typeof reader.result === 'string' ? reader.result : null);
            setLogoFailed(false);
          }
        };
        reader.onerror = () => { if (!cancelled) setLogoFailed(true); };
        reader.readAsDataURL(blob);
      } catch {
        if (!cancelled) { setLogoDataUrl(null); setLogoFailed(true); }
      }
    })();
    return () => { cancelled = true; };
  }, [open, restaurantLogo]);

  useEffect(() => {
    if (!open) {
      setDownloadError(null);
      return;
    }

    const restorePointerState = unlockBodyInteractions();
    return () => {
      restorePointerState?.();
    };
  }, [open]);

  if (!open) return null;

  const dateStr = new Date(createdAt || Date.now()).toLocaleString('bn-BD', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
  const shortId = orderId.slice(0, 6).toUpperCase();
  const subtotal = items.reduce((s, it) => s + Number(it.price) * it.quantity, 0);
  const itemCount = items.reduce((s, it) => s + it.quantity, 0);
  const totalSaved = discount + loyaltyDiscount + loyaltyOfferDiscount;
  const handleDismiss = () => {
    if (downloading) return;
    onClose();
  };

  const handleDownload = async () => {
    setShowDebug(true);
    setDebugLog([]);
    const filename = `Receipt-${shortId}.png`;
    pushLog(`start · agent=${navigator.userAgent.slice(0, 60)}…`);
    pushLog(`logo: dataUrl=${logoDataUrl ? 'yes' : 'no'} failed=${logoFailed}`);
    pushLog(`qr: ${qrDataUrl ? 'ready' : 'missing'}`);
    pushLog(`items=${items.length} total=${total}`);

    if (!cardRef.current) {
      pushLog('cardRef is null — aborting', 'err');
      toast({ title: 'Receipt not ready', variant: 'destructive' });
      return;
    }
    pushLog(`card size: ${cardRef.current.offsetWidth}×${cardRef.current.offsetHeight}px`);

    const { exportNode, cleanup } = cloneReceiptCardForExport(cardRef.current);

    setDownloading(true);
    setDownloadError(null);
    try {
      pushLog('waiting for fonts…');
      await document.fonts?.ready?.catch((e) => pushLog(`fonts.ready err: ${(e as Error).message}`, 'err'));
      pushLog('fonts ok', 'ok');

      await new Promise((r) => window.setTimeout(r, 32));
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
      const { yieldToMain } = await import('@/lib/pdfProgress');
      await yieldToMain();
      pushLog('loading html2canvas-pro chunk…');
      const html2canvas: Html2CanvasPro = (await import('html2canvas-pro')).default;
      await yieldToMain();
      pushLog('calling html2canvas…');

      const exportScale = window.innerWidth < 480 ? 1.5 : 2;

      const canvas = await html2canvas(exportNode, {
        backgroundColor: '#FFFFFF',
        scale: exportScale,
        useCORS: true,
        allowTaint: true,
        logging: false,
        imageTimeout: 4000,
      });
      await yieldToMain();
      pushLog(`canvas ready: ${canvas.width}×${canvas.height}`, 'ok');

      // Direct download — no new tab
      const result = await downloadCanvasAsPng(canvas, filename, null);
      pushLog(`download triggered: ${result.downloadTriggered} · ${result.mode} · ${result.sizeKb}kb`, 'ok');

      toast({
        title: '✅ Receipt downloaded',
        description: `${result.sizeKb}KB · Downloads folder check করুন`,
      });

      setDownloading(false);
      // Close modal after successful download
      window.setTimeout(() => onClose(), 600);
    } catch (e) {
      const err = e as Error;
      console.error('[invoice] download failed', err);
      const msg = err.message || 'Unknown error';
      pushLog(`FAILED: ${err.name}: ${msg}`, 'err');
      if (err.stack) pushLog(`stack: ${err.stack.split('\n').slice(0, 3).join(' | ')}`, 'err');
      setDownloadError(msg);
      setDownloading(false);
      toast({ title: 'Download failed', description: msg, variant: 'destructive' });
    } finally {
      cleanup();
    }
  };

  const copyDebugLog = async () => {
    const text = debugLog.map((d) => `[${d.t}] ${d.level.toUpperCase()} ${d.msg}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: '📋 Debug log copied' });
    } catch {
      toast({ title: 'Copy failed', variant: 'destructive' });
    }
  };

  const handleRetry = () => handleDownload();

  // Decide what to render in the logo slot — always rendered into canvas
  const renderLogo = () => {
    if (logoDataUrl && !logoFailed) {
      return (
        <img
          src={logoDataUrl}
          alt={restaurantName}
          className="w-12 h-12 rounded-full mx-auto mb-1.5 border-2 border-white object-cover bg-white shadow"
        loading="lazy" decoding="async"/>
      );
    }
    return (
      <div className="w-12 h-12 rounded-full mx-auto mb-1.5 border-2 border-white bg-white/25 grid place-items-center text-lg font-extrabold">
        {restaurantName.charAt(0).toUpperCase()}
      </div>
    );
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-auto"
      style={{ touchAction: 'manipulation' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleDismiss();
      }}
    >
      <div
        className="w-full max-w-[380px] bg-card rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden pointer-events-auto"
        style={{ touchAction: 'manipulation' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header bar */}
        <div className="flex items-center justify-between px-3 pt-3 pb-2 shrink-0 border-b border-border/50">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-full grid place-items-center shrink-0" style={{ backgroundColor: `${brandColor}20`, color: brandColor }}>
              <Check className="w-3.5 h-3.5" strokeWidth={3} />
            </div>
            <h3 className="font-bold text-xs truncate">আপনার রিসিট · 9:16</h3>
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); handleDismiss(); }}
            className="p-1.5 rounded-full hover:bg-muted shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        {/* Scrollable preview area */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 min-h-0 bg-muted/30 flex justify-center">
          {/* 9:16 receipt card — fixed 360 x 640 */}
          <div
            ref={cardRef}
            className="relative overflow-hidden"
            style={{
              width: '360px',
              height: '640px',
              fontFamily: '"Plus Jakarta Sans", "Hind Siliguri", system-ui, sans-serif',
              color: '#0F172A',
              background: '#FFFFFF',
              borderRadius: '20px',
              boxShadow: '0 20px 60px -20px rgba(0,0,0,0.25)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Brand banner */}
            <div
              className="px-4 pt-4 pb-3 text-center text-white relative overflow-hidden shrink-0"
              style={{
                background: `linear-gradient(135deg, ${brandColor} 0%, ${brandColor}dd 100%)`,
              }}
            >
              <div className="absolute inset-0 opacity-10" style={{
                backgroundImage: 'radial-gradient(circle at 20% 20%, white 1px, transparent 1.5px), radial-gradient(circle at 70% 60%, white 1px, transparent 1.5px)',
                backgroundSize: '24px 24px',
              }} />
              <div className="relative">
                {renderLogo()}
                <h2 className="text-base font-extrabold leading-tight tracking-tight drop-shadow-sm truncate px-2">{restaurantName}</h2>
                {restaurantTagline && (
                  <p className="text-[10px] opacity-95 mt-0.5 italic truncate px-2">{restaurantTagline}</p>
                )}
                <div className="mt-2 inline-flex items-center gap-1.5 bg-white/25 rounded-full px-2.5 py-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-300" />
                  <span className="text-[9px] font-bold uppercase tracking-widest">Paid</span>
                </div>
              </div>
            </div>

            {/* Meta row */}
            <div className="grid grid-cols-3 gap-1 px-3 py-2 text-center border-b border-dashed border-gray-200 shrink-0">
              <div>
                <p className="text-[8px] uppercase tracking-wide text-gray-400 font-semibold">Order</p>
                <p className="text-[11px] font-extrabold mt-0.5" style={{ color: brandColor }}>#{shortId}</p>
              </div>
              <div className="border-x border-gray-100">
                <p className="text-[8px] uppercase tracking-wide text-gray-400 font-semibold">টেবিল</p>
                <p className="text-[11px] font-extrabold mt-0.5">{String(tableNumber).padStart(2, '0')}</p>
              </div>
              <div>
                <p className="text-[8px] uppercase tracking-wide text-gray-400 font-semibold">তারিখ</p>
                <p className="text-[10px] font-bold mt-0.5 leading-tight">{dateStr}</p>
              </div>
            </div>

            {/* Customer one-liner */}
            <div className="px-3 py-1.5 text-[10px] text-gray-600 flex justify-between items-center shrink-0">
              <span className="truncate"><span className="text-gray-400">গ্রাহক:</span> <span className="font-bold text-gray-800">{customerName}</span></span>
              {orderType && <span className="capitalize text-gray-500 shrink-0 ml-2">{orderType.replace(/_/g, ' ')}</span>}
            </div>

            {/* Items — scrollable region inside fixed height card */}
            <div className="px-3 flex-1 min-h-0 overflow-hidden">
              <div className="flex justify-between text-[8px] uppercase tracking-wider text-gray-400 font-bold pb-1 border-b border-gray-100">
                <span>আইটেম</span>
                <span>দাম</span>
              </div>
              <div className="divide-y divide-gray-50">
                {items.slice(0, 6).map((it, i) => (
                  <div key={i} className="flex justify-between text-[11px] py-1">
                    <span className="truncate pr-2 text-gray-800">
                      <span className="font-bold text-gray-500">{it.quantity}×</span> {it.name}
                    </span>
                    <span className="shrink-0 font-bold text-gray-900 tabular-nums">৳{(Number(it.price) * it.quantity).toFixed(0)}</span>
                  </div>
                ))}
                {items.length > 6 && (
                  <div className="text-[10px] py-1 text-gray-400 italic text-center">
                    + আরো {items.length - 6}টি আইটেম
                  </div>
                )}
              </div>
            </div>

            {/* Totals compact */}
            <div className="px-3 pt-1.5 pb-2 shrink-0 border-t border-dashed border-gray-200">
              <div className="flex justify-between text-[10px] text-gray-500">
                <span>Subtotal · {itemCount} item</span>
                <span className="font-semibold tabular-nums">৳{subtotal.toFixed(0)}</span>
              </div>
              {totalSaved > 0 && (
                <div className="flex justify-between text-[10px] text-emerald-700">
                  <span>Discount {loyaltyPointsRedeemed ? `(${loyaltyPointsRedeemed}pt)` : ''}</span>
                  <span className="font-semibold tabular-nums">−৳{totalSaved.toFixed(0)}</span>
                </div>
              )}
              {tipAmount > 0 && (
                <div className="flex justify-between text-[10px] text-gray-500">
                  <span>Tip</span>
                  <span className="font-semibold tabular-nums">৳{tipAmount.toFixed(0)}</span>
                </div>
              )}
              {platformFee > 0 && (
                <div className="flex justify-between text-[10px] text-gray-500">
                  <span>Service</span>
                  <span className="font-semibold tabular-nums">৳{platformFee.toFixed(0)}</span>
                </div>
              )}

              {/* TOTAL pill */}
              <div
                className="flex justify-between items-center mt-1.5 px-3 py-1.5 rounded-xl"
                style={{ background: `linear-gradient(135deg, ${brandColor}1a, ${brandColor}08)`, border: `1px solid ${brandColor}30` }}
              >
                <span className="text-[11px] font-extrabold text-gray-900">মোট পরিশোধ</span>
                <span className="text-lg font-extrabold tabular-nums" style={{ color: brandColor }}>৳{Number(total).toFixed(0)}</span>
              </div>
            </div>

            {/* Footer: QR + branding */}
            <div className="px-3 py-2 shrink-0 border-t border-gray-100 bg-gradient-to-br from-gray-50 to-white">
              <div className="flex items-center gap-2">
                {qrDataUrl ? (
                  <div className="shrink-0 p-0.5 bg-white rounded-md border border-gray-200">
                    <img src={qrDataUrl} alt="QR" className="w-[44px] h-[44px] block" loading="lazy" decoding="async"/>
                  </div>
                ) : (
                  <div className="w-[46px] h-[46px] rounded-md bg-white border border-gray-200 grid place-items-center shrink-0">
                    <span className="text-[7px] text-gray-400">QR</span>
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-extrabold leading-tight" style={{ color: brandColor }}>
                    ধন্যবাদ! আবার আসবেন 🙏
                  </p>
                  <p className="text-[8px] text-gray-500 mt-0.5 truncate">📱 Scan করে আবার order করুন</p>
                  <p className="text-[8px] text-gray-400 mt-0.5">
                    Powered by <span className="font-bold" style={{ color: brandColor }}>{appName}</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky action buttons */}
        <div className="px-3 py-3 shrink-0 border-t border-border/50 bg-card pointer-events-auto" style={{ touchAction: 'manipulation' }}>
          {showDebug && debugLog.length > 0 && (
            <div className="mb-2 rounded-lg border border-border bg-muted/40">
              <div className="flex items-center justify-between px-2 py-1 border-b border-border">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">🐞 Receipt debug</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); copyDebugLog(); }}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-background border border-border hover:bg-muted"
                  >
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setShowDebug(false); }}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-background border border-border hover:bg-muted"
                  >
                    Hide
                  </button>
                </div>
              </div>
              <div className="max-h-32 overflow-y-auto px-2 py-1 font-mono text-[10px] leading-tight space-y-0.5">
                {debugLog.map((d, i) => (
                  <div
                    key={i}
                    className={
                      d.level === 'err'
                        ? 'text-destructive'
                        : d.level === 'ok'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-foreground/80'
                    }
                  >
                    <span className="text-muted-foreground">[{d.t}]</span> {d.msg}
                  </div>
                ))}
              </div>
            </div>
          )}
          {downloadError && !downloading && (
            <div className="mb-2 p-2 rounded-lg bg-destructive/10 border border-destructive/30 flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-destructive shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-bold text-destructive">Download failed</p>
                <p className="text-[10px] text-destructive/80 truncate">{downloadError}</p>
              </div>
            </div>
          )}
          <div className="flex gap-2 pointer-events-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="flex-1 h-10 text-xs font-semibold rounded-xl touch-manipulation"
              onClick={(e) => { e.stopPropagation(); handleDismiss(); }}
              disabled={downloading}
            >
              Cancel
            </Button>
            {downloadError && !downloading ? (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                className="flex-1 h-10 text-xs font-bold shadow-md rounded-xl touch-manipulation"
                onClick={(e) => { e.stopPropagation(); handleRetry(); }}
              >
                <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                Retry
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                className="flex-1 h-10 text-xs text-white font-bold shadow-md rounded-xl touch-manipulation"
                style={{ backgroundColor: brandColor }}
                onClick={(e) => { e.stopPropagation(); handleDownload(); }}
                disabled={downloading}
              >
                {downloading ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Download className="w-3.5 h-3.5 mr-1.5" />}
                {downloading ? 'Saving...' : 'Download PNG'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
