import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG, QRCodeCanvas } from 'qrcode.react';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Plus, Trash2, Printer, ExternalLink, FileDown, Download, BellRing, Tag, Check, X, Copy, Calendar, BookOpen } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';
import { getBestPublicOrigin, getPublicOriginDetails } from '@/lib/publicUrl';

interface RTable { id: string; table_number: number; label: string | null; }
type TableStatus = 'free' | 'active' | 'calling';

const Tables = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: restaurant } = useOwnerRestaurant();
  const [newNum, setNewNum] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const canvasRefs = useRef<Record<number, HTMLCanvasElement | null>>({});

  // App name (e.g. "Flavor!") for the QR card branding
  const { data: appName = 'Flavor!' } = useQuery({
    queryKey: ['platform-app-name'],
    staleTime: 60 * 60 * 1000,
    queryFn: async () => {
      const { data } = await supabase.from('platform_settings').select('app_name').eq('id', 1).maybeSingle();
      return data?.app_name || 'Flavor!';
    },
  });

  const { data: tables = [] } = useQuery({
    queryKey: ['tables', restaurant?.id],
    enabled: !!restaurant,
    queryFn: async () => {
      const { data, error } = await supabase.from('restaurant_tables').select('id, table_number, label').eq('restaurant_id', restaurant!.id).order('table_number');
      if (error) throw error;
      return data as RTable[];
    },
  });

  // Live status: open orders + active waiter calls per table
  const { data: statusMap = {} } = useQuery({
    queryKey: ['table-status', restaurant?.id],
    enabled: !!restaurant,
    refetchInterval: 30000, // Phase 1: 5s → 30s; realtime channel still fires instantly
    queryFn: async () => {
      const [ordersRes, callsRes] = await Promise.all([
        supabase.from('orders').select('table_number, status').eq('restaurant_id', restaurant!.id).in('status', ['pending', 'preparing', 'ready']),
        supabase.from('waiter_calls').select('table_number').eq('restaurant_id', restaurant!.id).eq('status', 'pending'),
      ]);
      const map: Record<number, TableStatus> = {};
      (ordersRes.data || []).forEach((o) => { if (o.table_number) map[o.table_number] = 'active'; });
      (callsRes.data || []).forEach((c) => { if (c.table_number) map[c.table_number] = 'calling'; });
      return map;
    },
  });

  // Realtime invalidation
  useEffect(() => {
    if (!restaurant) return;
    const ch = supabase.channel(`table-status-${restaurant.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `restaurant_id=eq.${restaurant.id}` },
        () => qc.invalidateQueries({ queryKey: ['table-status', restaurant.id] }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'waiter_calls', filter: `restaurant_id=eq.${restaurant.id}` },
        () => qc.invalidateQueries({ queryKey: ['table-status', restaurant.id] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [restaurant, qc]);


  const nextTableNumber = (() => {
    const used = new Set(tables.map((t) => t.table_number));
    let n = 1;
    while (used.has(n)) n++;
    return n;
  })();

  const addMutation = useMutation({
    mutationFn: async ({ n, label }: { n: number; label: string }) => {
      if (tables.some((tb) => tb.table_number === n)) {
        throw new Error(t('ownerTables.tableExists', { n, next: nextTableNumber }));
      }
      const { error } = await supabase.from('restaurant_tables').insert({
        restaurant_id: restaurant!.id,
        table_number: n,
        label: label.trim() || null,
      });
      if (error) {
        if (error.code === '23505') throw new Error(t('ownerTables.tableExistsShort', { n }));
        throw error;
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['tables', restaurant?.id] }); setNewNum(''); setNewLabel(''); toast({ title: t('ownerTables.tableAdded') }); },
    onError: (e: Error) => toast({ title: t('ownerTables.cannotAdd'), description: e.message, variant: 'destructive' }),
  });

  const updateLabelMutation = useMutation({
    mutationFn: async ({ id, label }: { id: string; label: string }) => {
      const { error } = await supabase.from('restaurant_tables').update({ label: label.trim() || null }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tables', restaurant?.id] });
      setEditingId(null);
      setEditLabel('');
      toast({ title: t('ownerTables.labelUpdated') });
    },
    onError: (e: Error) => toast({ title: t('ownerOrders.failed'), description: e.message, variant: 'destructive' }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('restaurant_tables').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tables', restaurant?.id] }),
  });

  const publicOriginInfo = getPublicOriginDetails(restaurant?.custom_domain);
  const origin = getBestPublicOrigin(restaurant?.custom_domain);
  const getUrl = (n: number) => `${origin}/r/${restaurant?.slug}/t/${n}`;
  const preorderUrl = `${origin}/r/${restaurant?.slug}/preorder`;
  const menuUrl = `${origin}/r/${restaurant?.slug}`;
  const preorderCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const menuCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const copyLink = async (url: string, label: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: t('ownerTables.linkCopied', { label }) });
    } catch {
      toast({ title: t('ownerTables.copyFailed'), variant: 'destructive' });
    }
  };

  const downloadSimpleQR = (canvas: HTMLCanvasElement | null, filename: string) => {
    if (!canvas) {
      toast({ title: t('ownerTables.qrNotReady'), variant: 'destructive' });
      return;
    }
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Build a beautiful branded share-card PNG (Menu / Pre-Order) — restaurant name + app tag
  const buildShareCardCanvas = (
    qrCanvas: HTMLCanvasElement | null,
    opts: { title: string; subtitle: string; url: string; accent?: 'pink' | 'gold' },
  ): HTMLCanvasElement | null => {
    if (!qrCanvas) return null;
    const W = 720, H = 1040;
    const card = document.createElement('canvas');
    card.width = W; card.height = H;
    const ctx = card.getContext('2d');
    if (!ctx) return null;

    const PINK = opts.accent === 'gold' ? '#B8860B' : '#D6246E';
    const PINK_SOFT = opts.accent === 'gold' ? '#FFF6DC' : '#FCE4EC';
    const INK = '#1A1A1A';
    const MUTED = '#6B6B6B';

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, opts.accent === 'gold' ? '#FFFBEF' : '#FFF7FB');
    bg.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const pad = 36, r = 32;
    const x = pad, y = pad, w = W - pad * 2, h = H - pad * 2;
    const roundRect = (rx: number, ry: number, rw: number, rh: number, rad: number) => {
      ctx.beginPath();
      ctx.moveTo(rx + rad, ry);
      ctx.arcTo(rx + rw, ry, rx + rw, ry + rh, rad);
      ctx.arcTo(rx + rw, ry + rh, rx, ry + rh, rad);
      ctx.arcTo(rx, ry + rh, rx, ry, rad);
      ctx.arcTo(rx, ry, rx + rw, ry, rad);
      ctx.closePath();
    };
    ctx.fillStyle = '#FFFFFF';
    roundRect(x, y, w, h, r); ctx.fill();
    ctx.strokeStyle = PINK; ctx.lineWidth = 2; ctx.stroke();
    roundRect(x + 8, y + 8, w - 16, h - 16, r - 6);
    ctx.strokeStyle = PINK_SOFT; ctx.lineWidth = 1; ctx.stroke();

    // Top app-name tag pill
    ctx.font = '700 11px -apple-system, system-ui, sans-serif';
    const tag = `· Powered by ${appName} ·`.toUpperCase();
    const tagW = ctx.measureText(tag).width + 28;
    const tagH = 22, tagX = (W - tagW) / 2, tagY = 70;
    ctx.fillStyle = PINK_SOFT;
    roundRect(tagX, tagY, tagW, tagH, 11); ctx.fill();
    ctx.fillStyle = PINK;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(tag, W / 2, tagY + tagH / 2 + 1);
    ctx.textBaseline = 'alphabetic';

    // Restaurant name
    ctx.fillStyle = INK;
    ctx.font = '900 44px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.fillText(restaurant?.name ?? '', W / 2, 144);

    // Divider
    const dy = 168;
    ctx.fillStyle = PINK;
    ctx.beginPath(); ctx.arc(W / 2 - 60, dy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(W / 2 + 60, dy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PINK; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(W / 2 - 50, dy); ctx.lineTo(W / 2 + 50, dy); ctx.stroke();

    // Title (e.g. "ONLINE MENU" / "PRE-ORDER")
    ctx.fillStyle = PINK;
    ctx.font = '800 22px -apple-system, system-ui, sans-serif';
    ctx.fillText(opts.title.toUpperCase(), W / 2, 210);

    // Subtitle line
    ctx.fillStyle = MUTED;
    ctx.font = '500 15px -apple-system, system-ui, sans-serif';
    ctx.fillText(opts.subtitle, W / 2, 238);

    // Steps
    const steps: ReadonlyArray<readonly [string, string]> = [
      ['১', 'Phone-এর Camera খুলুন'],
      ['২', 'নিচের QR code-টি scan করুন'],
      ['৩', 'Order/Booking — সব phone থেকেই!'],
    ];
    let sy = 290;
    const stepX = 110;
    steps.forEach(([num, text]) => {
      ctx.fillStyle = PINK;
      ctx.beginPath(); ctx.arc(stepX, sy - 6, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 16px -apple-system, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(num, stepX, sy);
      ctx.fillStyle = INK;
      ctx.font = '500 17px -apple-system, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(text, stepX + 28, sy);
      sy += 38;
    });

    // QR
    const qrSize = 360;
    const qrX = (W - qrSize) / 2;
    const qrY = 450;
    ctx.fillStyle = PINK_SOFT;
    roundRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36, 18); ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    roundRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 12); ctx.fill();
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

    // CTA below QR
    ctx.fillStyle = PINK;
    ctx.font = '900 28px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('📱 SCAN ME', W / 2, qrY + qrSize + 56);

    ctx.fillStyle = MUTED;
    ctx.font = '500 14px -apple-system, system-ui, sans-serif';
    ctx.fillText('No app install — direct browser-এ চলবে', W / 2, qrY + qrSize + 82);

    // Footer URL
    ctx.fillStyle = '#B8B8B8';
    ctx.font = '400 11px -apple-system, system-ui, sans-serif';
    const shortUrl = opts.url.length > 60 ? opts.url.slice(0, 57) + '…' : opts.url;
    ctx.fillText(shortUrl, W / 2, H - 60);

    return card;
  };

  const downloadShareCard = (
    canvas: HTMLCanvasElement | null,
    opts: { title: string; subtitle: string; url: string; filename: string; accent?: 'pink' | 'gold' },
  ) => {
    const built = buildShareCardCanvas(canvas, opts);
    if (!built) {
      toast({ title: t('ownerTables.qrNotReady'), description: t('ownerTables.tryAgainLater'), variant: 'destructive' });
      return;
    }
    const a = document.createElement('a');
    a.href = built.toDataURL('image/png');
    a.download = opts.filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    toast({ title: t('ownerTables.cardDownloaded') });
  };

  // Build a beautiful card-style PNG — premium scan card
  const buildCardCanvas = (n: number, label: string | null): HTMLCanvasElement | null => {
    const qr = canvasRefs.current[n];
    if (!qr) return null;
    const W = 720, H = 1040;
    const card = document.createElement('canvas');
    card.width = W; card.height = H;
    const ctx = card.getContext('2d');
    if (!ctx) return null;

    const PINK = '#D6246E';
    const PINK_SOFT = '#FCE4EC';
    const INK = '#1A1A1A';
    const MUTED = '#6B6B6B';

    // Soft cream → white background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#FFF7FB');
    bg.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Outer rounded panel with double-line border
    const pad = 36;
    const r = 32;
    const x = pad, y = pad, w = W - pad * 2, h = H - pad * 2;
    const roundRect = (rx: number, ry: number, rw: number, rh: number, rad: number) => {
      ctx.beginPath();
      ctx.moveTo(rx + rad, ry);
      ctx.arcTo(rx + rw, ry, rx + rw, ry + rh, rad);
      ctx.arcTo(rx + rw, ry + rh, rx, ry + rh, rad);
      ctx.arcTo(rx, ry + rh, rx, ry, rad);
      ctx.arcTo(rx, ry, rx + rw, ry, rad);
      ctx.closePath();
    };
    ctx.fillStyle = '#FFFFFF';
    roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.strokeStyle = PINK;
    ctx.lineWidth = 2;
    ctx.stroke();
    roundRect(x + 8, y + 8, w - 16, h - 16, r - 6);
    ctx.strokeStyle = PINK_SOFT;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Tiny app tagline pill (small, top)
    ctx.font = '600 11px -apple-system, system-ui, sans-serif';
    const tag = `· Powered by ${appName} ·`;
    const tagW = ctx.measureText(tag.toUpperCase()).width + 28;
    const tagH = 22, tagX = (W - tagW) / 2, tagY = 70;
    ctx.fillStyle = PINK_SOFT;
    roundRect(tagX, tagY, tagW, tagH, 11);
    ctx.fill();
    ctx.fillStyle = PINK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag.toUpperCase(), W / 2, tagY + tagH / 2 + 1);
    ctx.textBaseline = 'alphabetic';

    // Restaurant name — elegant serif
    ctx.fillStyle = INK;
    ctx.font = '900 44px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.fillText(restaurant?.name ?? '', W / 2, 144);

    // Decorative divider: dot — line — dot
    const dy = 168;
    ctx.fillStyle = PINK;
    ctx.beginPath(); ctx.arc(W / 2 - 60, dy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(W / 2 + 60, dy, 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PINK;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(W / 2 - 50, dy); ctx.lineTo(W / 2 + 50, dy); ctx.stroke();

    // Instructions block — CENTER (between header and QR)
    ctx.fillStyle = MUTED;
    ctx.font = '700 13px -apple-system, system-ui, sans-serif';
    ctx.fillText('কীভাবে ORDER করবেন'.toUpperCase(), W / 2, 200);

    const steps: ReadonlyArray<readonly [string, string]> = [
      ['১', 'Google app খুলে 📷 Camera icon-এ tap করুন'],
      ['২', 'নিচের QR code-টি scan করুন'],
      ['৩', 'Menu দেখুন, order দিন — table-এ চলে আসবে!'],
    ];

    let sy = 240;
    const stepX = 90;
    steps.forEach(([num, text]) => {
      ctx.fillStyle = PINK;
      ctx.beginPath();
      ctx.arc(stepX, sy - 6, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 16px -apple-system, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(num, stepX, sy);
      ctx.fillStyle = INK;
      ctx.font = '500 17px -apple-system, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(text, stepX + 28, sy);
      sy += 42;
    });

    // QR with soft pink frame
    const qrSize = 320;
    const qrX = (W - qrSize) / 2;
    const qrY = 410;
    ctx.fillStyle = PINK_SOFT;
    roundRect(qrX - 18, qrY - 18, qrSize + 36, qrSize + 36, 16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    roundRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 12);
    ctx.fill();
    ctx.drawImage(qr, qrX, qrY, qrSize, qrSize);

    // Table number — BIG centerpiece below QR
    ctx.fillStyle = MUTED;
    ctx.font = '700 13px -apple-system, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('YOUR TABLE', W / 2, qrY + qrSize + 56);

    ctx.fillStyle = PINK;
    ctx.font = '900 72px Georgia, "Times New Roman", serif';
    ctx.fillText(String(n), W / 2, qrY + qrSize + 130);

    if (label) {
      ctx.fillStyle = MUTED;
      ctx.font = '600 18px -apple-system, system-ui, sans-serif';
      ctx.fillText(label, W / 2, qrY + qrSize + 158);
    }

    // Footer URL — tiny
    ctx.fillStyle = '#B8B8B8';
    ctx.font = '400 11px -apple-system, system-ui, sans-serif';
    ctx.fillText(getUrl(n), W / 2, H - 60);

    return card;
  };

  // Download a single QR as a beautiful card PNG
  const downloadQR = (n: number) => {
    const tbl = tables.find((t) => t.table_number === n);
    const card = buildCardCanvas(n, tbl?.label ?? null);
    if (!card) {
      toast({ title: t('ownerTables.qrNotReady'), description: t('ownerTables.tryAgainLater'), variant: 'destructive' });
      return;
    }
    const url = card.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${restaurant?.slug || 'qr'}-table-${n}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Print a single QR — beautiful card with scan instructions
  const printSingleQR = (n: number) => {
    const tbl = tables.find((t) => t.table_number === n);
    const card = buildCardCanvas(n, tbl?.label ?? null);
    if (!card) {
      toast({ title: t('ownerTables.qrNotReady'), description: t('ownerTables.tryAgainLater'), variant: 'destructive' });
      return;
    }
    const dataUrl = card.toDataURL('image/png');
    const w = window.open('', '_blank');
    if (!w) {
      toast({ title: t('ownerTables.popupBlocked'), description: t('ownerTables.allowPopups'), variant: 'destructive' });
      return;
    }
    w.document.open();
    w.document.write(`<!doctype html><html><head><title>Table ${n} — ${escapeHtml(restaurant?.name ?? '')}</title>
      <style>
        @page { size: A4; margin: 12mm; }
        body{font-family:-apple-system,system-ui,sans-serif;text-align:center;padding:0;margin:0;background:#fff}
        img{max-width:90%;max-height:90vh;display:block;margin:20px auto}
      </style></head><body>
        <img id="qr" src="${dataUrl}" alt="Table ${n}" loading="lazy" decoding="async"/>
        <script>
          var img = document.getElementById('qr');
          function go(){ setTimeout(function(){ window.focus(); window.print(); }, 200); }
          if (img.complete) go(); else img.onload = go;
        </script>
      </body></html>`);
    w.document.close();
  };

  // Bulk print: all tables on A4 grid — each QR embedded as data URL (no external script needed)
  const printAllQRs = () => {
    if (tables.length === 0) return;
    const missing = tables.filter((tb) => !canvasRefs.current[tb.table_number]);
    if (missing.length > 0) {
      toast({ title: t('ownerTables.qrLoading'), description: t('ownerTables.tryAgainLater'), variant: 'destructive' });
      return;
    }
    const w = window.open('', '_blank');
    if (!w) {
      toast({ title: t('ownerTables.popupBlocked'), description: t('ownerTables.allowPopups'), variant: 'destructive' });
      return;
    }
    const cards = tables.map((tb) => {
      const dataUrl = canvasRefs.current[tb.table_number]!.toDataURL('image/png');
      return `<div class="card">
        <div class="logo">${escapeHtml(restaurant?.name ?? '')}</div>
        <div class="num">Table ${tb.table_number}</div>
        <img src="${dataUrl}" class="qr" alt="QR ${tb.table_number}" loading="lazy" decoding="async"/>
        <div class="cta">📱 Scan to Order</div>
      </div>`;
    }).join('');

    w.document.open();
    w.document.write(`<!doctype html><html><head><title>${escapeHtml(restaurant?.name ?? '')} — All Table QR Codes</title>
      <style>
        @page { size: A4; margin: 12mm; }
        body { font-family:-apple-system,system-ui,sans-serif; margin:0; padding:0; }
        h1 { text-align:center; margin:16px 0 24px; color:#D6246E; font-size:22px; }
        .grid { display:grid; grid-template-columns:repeat(2, 1fr); gap:10mm; padding:0 4mm; }
        .card { border:2px dashed #D6246E; border-radius:12px; padding:14px; text-align:center; page-break-inside:avoid; background:#fff; }
        .logo { font-size:13px; font-weight:800; color:#D6246E; margin-bottom:4px; letter-spacing:.5px; text-transform:uppercase; }
        .num { font-size:26px; font-weight:900; margin-bottom:10px; color:#111; }
        .qr { width:200px; height:200px; display:block; margin:6px auto; }
        .cta { font-size:12px; color:#666; margin-top:8px; font-weight:600; }
        @media print { h1 { display:none; } }
      </style></head><body>
        <h1>${escapeHtml(restaurant?.name ?? '')} — Table QR Codes</h1>
        <div class="grid">${cards}</div>
        <script>
          var imgs = document.querySelectorAll('img');
          var loaded = 0;
          function check(){ loaded++; if (loaded >= imgs.length) setTimeout(function(){ window.focus(); window.print(); }, 250); }
          imgs.forEach(function(im){ if (im.complete) check(); else im.onload = check; });
        </script>
      </body></html>`);
    w.document.close();
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl">
      <div className="mb-5 flex items-start justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-extrabold">{t('owner.tablesTitle')}</h2>
        </div>
        {tables.length > 0 && (
          <Button onClick={printAllQRs} variant="default">
            <FileDown className="w-4 h-4 mr-1" /> {t('ownerTables.printAllOnA4', { count: tables.length })}
          </Button>
        )}
      </div>

      <Card className="p-3 mb-5 grid grid-cols-1 sm:grid-cols-[120px_1fr_auto] gap-2">
        <Input type="number" min="1" placeholder={t('ownerTables.addPlaceholderNum', { next: nextTableNumber })} value={newNum} onChange={(e) => setNewNum(e.target.value)} />
        <Input
          placeholder={t('ownerTables.zoneLabelPlaceholder')}
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          maxLength={40}
        />
        <Button onClick={() => addMutation.mutate({ n: Number(newNum || nextTableNumber), label: newLabel })} disabled={addMutation.isPending}>
          <Plus className="w-4 h-4 mr-1" /> {t('ownerTables.addBtn')}
        </Button>
      </Card>

      {/* Shareable customer links — Menu + Pre-Order */}
      {restaurant?.slug && (
        <Card className="p-4 mb-5 bg-gradient-to-br from-card via-card to-primary/5 border-primary/20">
          <div className="flex items-start gap-2 mb-4">
            <div className="p-2 rounded-lg bg-primary/10">
              <BookOpen className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">{t('ownerTables.shareLinksTitle')}</h3>
              <p className="text-xs text-muted-foreground">{t('ownerTables.shareLinksDesc')}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Menu link — branded share card */}
            <div className="group relative overflow-hidden rounded-2xl p-4 bg-gradient-to-br from-card via-card to-primary/5 border border-border/60 hover:border-primary/50 hover:shadow-2xl hover:shadow-primary/10 hover:-translate-y-1 transition-all duration-500">
              <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-primary/10 to-transparent pointer-events-none" />
              <div className="flex items-center justify-between mb-3 relative">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-[9px] font-extrabold tracking-widest uppercase">
                  · {appName} ·
                </span>
                <span className="text-[9px] font-bold tracking-wider text-muted-foreground uppercase">{t('ownerTables.menu')}</span>
              </div>
              <div className="flex gap-3 items-center relative">
                <div className="relative bg-white p-2.5 rounded-xl shrink-0 ring-1 ring-border shadow-md group-hover:ring-primary/50 group-hover:shadow-primary/20 group-hover:shadow-lg transition-all">
                  <QRCodeSVG value={menuUrl} size={92} />
                  <div className="absolute inset-2.5 rounded-md overflow-hidden pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-primary to-transparent animate-[scan_1.6s_ease-in-out_infinite]" />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-extrabold text-sm leading-tight truncate">{restaurant.name}</p>
                  <div className="flex items-center gap-1 mt-0.5 mb-1.5">
                    <BookOpen className="w-3 h-3 text-primary" />
                    <p className="text-[11px] font-semibold text-muted-foreground">{t('ownerTables.browseMenu')}</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground/70 break-all font-mono line-clamp-1 mb-2">{menuUrl}</p>
                  <div className="flex gap-1.5 flex-wrap">
                    <Button size="sm" variant="outline" className="h-7 text-xs hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all hover:scale-105" onClick={() => copyLink(menuUrl, t('ownerTables.menu'))}>
                      <Copy className="w-3 h-3 mr-1" /> {t('ownerTables.copy')}
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 text-xs bg-primary text-primary-foreground hover:bg-primary/90 hover:scale-105 transition-all shadow-sm"
                      onClick={() => downloadShareCard(menuCanvasRef.current, {
                        title: t('ownerTables.menuShareTitle'),
                        subtitle: t('ownerTables.menuShareSubtitle'),
                        url: menuUrl,
                        filename: `${restaurant.slug}-menu-card.png`,
                      })}
                    >
                      <Download className="w-3 h-3 mr-1" /> {t('ownerTables.card')}
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 text-xs hover:bg-accent hover:scale-105 transition-all" onClick={() => window.open(menuUrl, '_blank')}>
                      <ExternalLink className="w-3 h-3 mr-1" /> {t('ownerTables.open')}
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Pre-Order link — featured branded card */}
            <div className="group relative overflow-hidden rounded-2xl p-4 bg-gradient-to-br from-primary/10 via-primary/5 to-primary/15 border-2 border-primary/40 hover:border-primary hover:shadow-2xl hover:shadow-primary/20 hover:-translate-y-1 transition-all duration-500">
              <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/30 to-transparent pointer-events-none" />
              <div className="absolute -top-px -right-px px-2.5 py-1 rounded-bl-xl rounded-tr-2xl bg-primary text-primary-foreground text-[9px] font-extrabold tracking-widest shadow-lg">
                ⭐ {t('ownerTables.featured').replace('⭐ ','')}
              </div>
              <div className="flex items-center justify-between mb-3 relative">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/20 text-primary text-[9px] font-extrabold tracking-widest uppercase">
                  · {appName} ·
                </span>
                <span className="text-[9px] font-bold tracking-wider text-primary uppercase">{t('ownerTables.preorder')}</span>
              </div>
              <div className="flex gap-3 items-center relative">
                <div className="relative bg-white p-2.5 rounded-xl shrink-0 ring-2 ring-primary/40 shadow-md group-hover:ring-primary/70 group-hover:scale-105 transition-all">
                  <QRCodeSVG value={preorderUrl} size={92} />
                  <div className="absolute inset-2.5 rounded-md overflow-hidden pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-primary to-transparent animate-[scan_1.6s_ease-in-out_infinite]" />
                  </div>
                  <div className="absolute -inset-1 rounded-xl border-2 border-primary/40 animate-ping opacity-0 group-hover:opacity-60" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-extrabold text-sm leading-tight truncate">{restaurant.name}</p>
                  <div className="flex items-center gap-1 mt-0.5 mb-1.5">
                    <Calendar className="w-3 h-3 text-primary" />
                    <p className="text-[11px] font-semibold text-muted-foreground">{t('ownerTables.advanceBooking')}</p>
                  </div>
                  <p className="text-[10px] text-muted-foreground/70 break-all font-mono line-clamp-1 mb-2">{preorderUrl}</p>
                  <div className="flex gap-1.5 flex-wrap">
                    <Button size="sm" variant="outline" className="h-7 text-xs bg-card hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all hover:scale-105" onClick={() => copyLink(preorderUrl, t('ownerTables.preorder'))}>
                      <Copy className="w-3 h-3 mr-1" /> {t('ownerTables.copy')}
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 text-xs bg-primary text-primary-foreground hover:bg-primary/90 hover:scale-105 transition-all shadow-sm"
                      onClick={() => downloadShareCard(preorderCanvasRef.current, {
                        title: t('ownerTables.preorderShareTitle'),
                        subtitle: t('ownerTables.preorderShareSubtitle'),
                        url: preorderUrl,
                        filename: `${restaurant.slug}-preorder-card.png`,
                        accent: 'gold',
                      })}
                    >
                      <Download className="w-3 h-3 mr-1" /> {t('ownerTables.card')}
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 text-xs hover:bg-accent hover:scale-105 transition-all" onClick={() => window.open(preorderUrl, '_blank')}>
                      <ExternalLink className="w-3 h-3 mr-1" /> {t('ownerTables.open')}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {tables.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">{t('ownerTables.noTablesYet')}</Card>
      ) : (
        <>
          <div className="flex items-center gap-3 mb-3 text-xs text-muted-foreground flex-wrap">
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-muted-foreground/40" /> {t('ownerTables.free')}</span>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500" /> {t('ownerTables.activeOrder')}</span>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-destructive animate-pulse" /> {t('ownerTables.callingWaiter')}</span>
            <span className="ml-auto">{t('ownerTables.liveAuto')}</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {tables.map((tb) => {
              const status: TableStatus = statusMap[tb.table_number] || 'free';
              const ringClass = status === 'calling' ? 'ring-2 ring-destructive ring-offset-2 ring-offset-background animate-pulse' : status === 'active' ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-background' : '';
              return (
                <Card key={tb.id} className={`p-4 text-center relative ${ringClass}`}>
                  <div className="absolute top-2 right-2">
                    {status === 'calling' && <span className="bg-destructive text-destructive-foreground text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1"><BellRing className="w-2.5 h-2.5" />{t('ownerTables.callBadge')}</span>}
                    {status === 'active' && <span className="bg-emerald-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">{t('ownerTables.activeBadge')}</span>}
                    {status === 'free' && <span className="bg-muted text-muted-foreground text-[10px] font-bold px-2 py-0.5 rounded-full">{t('ownerTables.freeBadge')}</span>}
                  </div>
                  <p className="text-[11px] font-bold text-primary uppercase tracking-wider">{restaurant?.name}</p>
                  <p className="font-bold text-lg">{t('ownerTables.tableLabel')} {tb.table_number}</p>
                  {/* Label / zone editor */}
                  {editingId === tb.id ? (
                    <div className="flex gap-1 items-center mb-2 mt-1">
                      <Input
                        value={editLabel}
                        onChange={(e) => setEditLabel(e.target.value)}
                        placeholder={t('ownerTables.zoneLabelInput')}
                        maxLength={40}
                        className="h-7 text-xs"
                        autoFocus
                      />
                      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0"
                        onClick={() => updateLabelMutation.mutate({ id: tb.id, label: editLabel })}
                        disabled={updateLabelMutation.isPending}>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0"
                        onClick={() => { setEditingId(null); setEditLabel(''); }}>
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { setEditingId(tb.id); setEditLabel(tb.label || ''); }}
                      className="inline-flex items-center gap-1 mb-2 mt-0.5 text-[11px] font-medium text-muted-foreground hover:text-primary hover:underline"
                      title={t('ownerTables.addZoneLabel')}
                    >
                      <Tag className="w-3 h-3" />
                      {tb.label || t('ownerTables.addZoneLabel')}
                    </button>
                  )}
                  <div className="bg-white p-2 rounded-lg inline-block mb-3">
                    <QRCodeSVG value={getUrl(tb.table_number)} size={120} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Button size="sm" variant="outline" onClick={() => printSingleQR(tb.table_number)}>
                      <Printer className="w-3.5 h-3.5 mr-1" /> {t('ownerTables.print')}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => downloadQR(tb.table_number)}>
                      <Download className="w-3.5 h-3.5 mr-1" /> {t('ownerTables.downloadPng')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => window.open(getUrl(tb.table_number), '_blank')}>
                      <ExternalLink className="w-3.5 h-3.5 mr-1" /> {t('ownerTables.preview')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { if (confirm(t('ownerTables.deleteConfirm'))) deleteMutation.mutate(tb.id); }}>
                      <Trash2 className="w-3.5 h-3.5 mr-1 text-destructive" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Hidden high-res canvases used for download / print (not visible to user) */}
      <div style={{ position: 'absolute', left: -99999, top: -99999, width: 0, height: 0, overflow: 'hidden' }} aria-hidden>
        {restaurant?.slug && (
          <>
            <QRCodeCanvas value={menuUrl} size={512} level="H" includeMargin ref={menuCanvasRef} />
            <QRCodeCanvas value={preorderUrl} size={512} level="H" includeMargin ref={preorderCanvasRef} />
          </>
        )}
      </div>
      <div style={{ position: 'absolute', left: -99999, top: -99999, width: 0, height: 0, overflow: 'hidden' }} aria-hidden>
        {tables.map((tb) => (
          <QRCodeCanvas
            key={tb.id}
            value={getUrl(tb.table_number)}
            size={512}
            level="H"
            includeMargin
            ref={(el) => { canvasRefs.current[tb.table_number] = el; }}
          />
        ))}
      </div>
    </div>
  );
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export default Tables;
