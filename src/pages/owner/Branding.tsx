import { useState, useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Upload, Loader2, Palette, Image as ImageIcon, Globe, Copy, ExternalLink, Receipt, Clock, CheckCircle2, AlertTriangle, XCircle, RefreshCw, MapPin, Cloud, Star } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/hooks/use-toast';
import { useDomainStatus } from '@/hooks/useDomainStatus';
import { buildGoogleReviewUrl, isLikelyValidPlaceId } from '@/lib/googleReview';
import { imgThumb, imgBanner } from '@/lib/imageTransform';
import { useTranslation, Trans } from 'react-i18next';

const Branding = () => {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { data: restaurant } = useOwnerRestaurant();
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#D6246E');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const [customDomain, setCustomDomain] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [vatNumber, setVatNumber] = useState('');
  const [bkashNumber, setBkashNumber] = useState('');
  const [nagadNumber, setNagadNumber] = useState('');
  const [preorderEnabled, setPreorderEnabled] = useState(true);
  const [preorderLeadMinutes, setPreorderLeadMinutes] = useState(30);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [hhOverride, setHhOverride] = useState(false);
  const [hhEnabled, setHhEnabled] = useState(false);
  const [hhStart, setHhStart] = useState('15:00');
  const [hhEnd, setHhEnd] = useState('17:00');
  const [hhDiscount, setHhDiscount] = useState(10);
  const [latitude, setLatitude] = useState<string>('');
  const [longitude, setLongitude] = useState<string>('');
  const [weatherEnabled, setWeatherEnabled] = useState(true);
  const [locating, setLocating] = useState(false);
  const [googlePlaceId, setGooglePlaceId] = useState('');
  const [googleThreshold, setGoogleThreshold] = useState(5);
  const logoInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const savedDomain = (restaurant as { custom_domain?: string | null } | undefined)?.custom_domain || '';
  const { data: domainStatus, isFetching: domainChecking, refetch: recheckDomain } = useDomainStatus(savedDomain);

  useEffect(() => {
    if (restaurant) {
      setName(restaurant.name);
      setTagline(restaurant.tagline || '');
      setPrimaryColor(restaurant.primary_color || '#D6246E');
      setLogoUrl(restaurant.logo_url);
      setBannerUrl(restaurant.banner_url);
      setCustomDomain((restaurant as { custom_domain?: string | null }).custom_domain || '');
      const r = restaurant as { address?: string | null; phone?: string | null; vat_number?: string | null; bkash_number?: string | null; nagad_number?: string | null; preorder_enabled?: boolean; preorder_lead_minutes?: number; happy_hour_override?: boolean; happy_hour_enabled?: boolean; happy_hour_start?: string; happy_hour_end?: string; happy_hour_discount_percent?: number };
      setAddress(r.address || '');
      setPhone(r.phone || '');
      setVatNumber(r.vat_number || '');
      setBkashNumber(r.bkash_number || '');
      setNagadNumber(r.nagad_number || '');
      setPreorderEnabled(r.preorder_enabled ?? true);
      setPreorderLeadMinutes(r.preorder_lead_minutes ?? 30);
      setHhOverride(r.happy_hour_override ?? false);
      setHhEnabled(r.happy_hour_enabled ?? false);
      setHhStart((r.happy_hour_start || '15:00:00').slice(0, 5));
      setHhEnd((r.happy_hour_end || '17:00:00').slice(0, 5));
      setHhDiscount(Number(r.happy_hour_discount_percent ?? 10));
      const r2 = restaurant as { latitude?: number | null; longitude?: number | null; weather_suggestions_enabled?: boolean | null };
      setLatitude(r2.latitude != null ? String(r2.latitude) : '');
      setLongitude(r2.longitude != null ? String(r2.longitude) : '');
      setWeatherEnabled(r2.weather_suggestions_enabled ?? true);
      const r3 = restaurant as { google_place_id?: string | null; google_review_threshold?: number | null };
      setGooglePlaceId(r3.google_place_id || '');
      setGoogleThreshold(r3.google_review_threshold ?? 5);
    }
  }, [restaurant]);

  const detectLocation = () => {
    if (!('geolocation' in navigator)) {
      toast({ title: t('ownerBranding.gpsNotSupported'), variant: 'destructive' });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
        toast({ title: t('ownerBranding.locationDetected'), description: t('ownerBranding.saveReminder') });
      },
      (err) => {
        setLocating(false);
        toast({ title: t('ownerBranding.locationFailed'), description: err.message, variant: 'destructive' });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const upload = async (file: File, kind: 'logo' | 'banner') => {
    if (!restaurant) return;
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: t('ownerBranding.fileTooLarge'), description: t('ownerBranding.max5MB'), variant: 'destructive' });
      return;
    }
    const setUploading = kind === 'logo' ? setUploadingLogo : setUploadingBanner;
    setUploading(true);
    try {
      const ext = file.name.split('.').pop();
      const path = `${restaurant.id}/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('restaurant-assets').upload(path, file, { upsert: true });
      if (error) throw error;
      const { data: pub } = supabase.storage.from('restaurant-assets').getPublicUrl(path);
      const newUrl = pub.publicUrl;
      if (kind === 'logo') setLogoUrl(newUrl);
      else setBannerUrl(newUrl);
      // Persist immediately so customer menu sees the new image even if owner forgets to press Save
      const { error: dbErr } = await supabase
        .from('restaurants')
        .update(kind === 'logo' ? { logo_url: newUrl } : { banner_url: newUrl })
        .eq('id', restaurant.id);
      if (dbErr) throw dbErr;
      qc.invalidateQueries({ queryKey: ['owner-restaurant'] });
      qc.invalidateQueries({ queryKey: ['public-restaurant-core'] });
      qc.invalidateQueries({ queryKey: ['public-restaurant-extra'] });
      toast({ title: kind === 'logo' ? t('ownerBranding.logoUploaded') : t('ownerBranding.bannerUploaded') });
    } catch (e) {
      toast({ title: t('ownerBranding.uploadFailed'), description: (e as Error).message, variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!restaurant) throw new Error('No restaurant');
      if (!name.trim() || name.length > 100) throw new Error('Name 1-100 chars');
      if (tagline.length > 200) throw new Error('Tagline max 200 chars');
      if (!/^#[0-9A-Fa-f]{6}$/.test(primaryColor)) throw new Error('Invalid color');
      const cleanDomain = customDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
      if (cleanDomain && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(cleanDomain)) throw new Error('Invalid domain (e.g. mybiriyani.com)');
      if (address.length > 250) throw new Error('Address max 250 chars');
      if (phone.length > 30) throw new Error('Phone max 30 chars');
      if (vatNumber.length > 40) throw new Error('VAT number max 40 chars');
      const { error } = await supabase
        .from('restaurants')
        .update({
          name: name.trim(),
          tagline: tagline.trim() || null,
          primary_color: primaryColor,
          logo_url: logoUrl,
          banner_url: bannerUrl,
          custom_domain: cleanDomain || null,
          address: address.trim() || null,
          phone: phone.trim() || null,
          vat_number: vatNumber.trim() || null,
          bkash_number: bkashNumber.trim() || null,
          nagad_number: nagadNumber.trim() || null,
          preorder_enabled: preorderEnabled,
          preorder_lead_minutes: Math.max(5, Math.min(720, preorderLeadMinutes)),
          happy_hour_override: hhOverride,
          happy_hour_enabled: hhEnabled,
          happy_hour_start: hhStart + ':00',
          happy_hour_end: hhEnd + ':00',
          happy_hour_discount_percent: Math.max(0, Math.min(90, hhDiscount)),
          latitude: latitude ? Number(latitude) : null,
          longitude: longitude ? Number(longitude) : null,
          weather_suggestions_enabled: weatherEnabled,
          weather_cache: null,
          weather_cached_at: null,
          google_place_id: googlePlaceId.trim() || null,
          google_review_threshold: Math.max(1, Math.min(5, googleThreshold)),
        } as any)
        .eq('id', restaurant.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: t('ownerBranding.savedToast') });
      qc.invalidateQueries({ queryKey: ['owner-restaurant'] });
      qc.invalidateQueries({ queryKey: ['public-restaurant'] });
      qc.invalidateQueries({ queryKey: ['happy-hour'] });
    },
    onError: (e: Error) => toast({ title: t('ownerBranding.saveFailed'), description: e.message, variant: 'destructive' }),
  });

  if (!restaurant) return <div className="p-6 text-muted-foreground">{t('ownerBranding.loading')}</div>;

  return (
    <div className="p-4 md:p-6 max-w-3xl">
      <h2 className="text-2xl font-extrabold mb-1">{t('ownerBranding.title')}</h2>
      <p className="text-sm text-muted-foreground mb-6">{t('ownerBranding.subtitle')}</p>

      {/* Live preview */}
      <Card className="overflow-hidden mb-6 border-2" style={{ borderColor: primaryColor + '40' }}>
        <div className="h-32 bg-muted relative" style={bannerUrl ? { backgroundImage: `url(${imgBanner(bannerUrl)})`, backgroundSize: 'cover', backgroundPosition: 'center' } : { backgroundColor: primaryColor + '20' }}>
          {!bannerUrl && <div className="absolute inset-0 flex items-center justify-center text-muted-foreground text-xs">{t('ownerBranding.bannerPreview')}</div>}
        </div>
        <div className="p-4 flex items-center gap-3 -mt-8">
          <div className="w-16 h-16 rounded-2xl bg-card border-4 border-card shadow-lg overflow-hidden flex items-center justify-center" style={{ backgroundColor: logoUrl ? undefined : primaryColor }}>
            {logoUrl ? <img src={imgThumb(logoUrl)} alt="Logo" loading="lazy" decoding="async" className="w-full h-full object-cover" /> : <span className="text-primary-foreground font-bold text-xl">{name.charAt(0) || 'R'}</span>}
          </div>
          <div className="flex-1 min-w-0 mt-6">
            <p className="font-extrabold text-lg truncate" style={{ color: primaryColor }}>{name || t('ownerBranding.restaurantNameFallback')}</p>
            {tagline && <p className="text-xs text-muted-foreground truncate">{tagline}</p>}
          </div>
        </div>
      </Card>

      <div className="space-y-4">
        {/* Logo */}
        <Card className="p-4">
          <Label className="font-bold flex items-center gap-2 mb-2"><ImageIcon className="w-4 h-4" /> {t('ownerBranding.logo')}</Label>
          <div className="flex items-center gap-3">
            <div className="w-16 h-16 rounded-xl bg-muted overflow-hidden flex items-center justify-center shrink-0">
              {logoUrl ? <img src={imgThumb(logoUrl)} alt="Logo" loading="lazy" decoding="async" className="w-full h-full object-cover" /> : <ImageIcon className="w-6 h-6 text-muted-foreground" />}
            </div>
            <input ref={logoInput} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f, 'logo'); }} />
            <Button variant="outline" onClick={() => logoInput.current?.click()} disabled={uploadingLogo}>
              {uploadingLogo ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />}
              {logoUrl ? t('ownerBranding.changeLogo') : t('ownerBranding.uploadLogo')}
            </Button>
            {logoUrl && <Button variant="ghost" size="sm" onClick={() => setLogoUrl(null)}>{t('ownerBranding.remove')}</Button>}
          </div>
          <p className="text-xs text-muted-foreground mt-2">{t('ownerBranding.logoHint')}</p>
        </Card>

        {/* Banner */}
        <Card className="p-4">
          <Label className="font-bold flex items-center gap-2 mb-2"><ImageIcon className="w-4 h-4" /> {t('ownerBranding.coverBanner')}</Label>
          <div className="h-24 rounded-lg bg-muted mb-3 overflow-hidden">
            {bannerUrl ? <img src={imgBanner(bannerUrl)} alt="Banner" loading="lazy" decoding="async" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">{t('ownerBranding.noBanner')}</div>}
          </div>
          <input ref={bannerInput} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f, 'banner'); }} />
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => bannerInput.current?.click()} disabled={uploadingBanner}>
              {uploadingBanner ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />}
              {bannerUrl ? t('ownerBranding.changeBanner') : t('ownerBranding.uploadBanner')}
            </Button>
            {bannerUrl && <Button variant="ghost" size="sm" onClick={() => setBannerUrl(null)}>{t('ownerBranding.remove')}</Button>}
          </div>
          <p className="text-xs text-muted-foreground mt-2">{t('ownerBranding.bannerHint')}</p>
        </Card>

        {/* Name + tagline */}
        <Card className="p-4 space-y-3">
          <div>
            <Label htmlFor="name" className="text-xs">{t('ownerBranding.restaurantName')}</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
          </div>
          <div>
            <Label htmlFor="tagline" className="text-xs">{t('ownerBranding.tagline')}</Label>
            <Textarea id="tagline" value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={200} placeholder={t('ownerBranding.taglinePlaceholder')} rows={2} />
            <p className="text-[10px] text-muted-foreground mt-1">{tagline.length}/200</p>
          </div>
        </Card>

        {/* Color */}
        <Card className="p-4">
          <Label className="font-bold flex items-center gap-2 mb-2"><Palette className="w-4 h-4" /> {t('ownerBranding.primaryColor')}</Label>
          <div className="flex items-center gap-3">
            <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="w-14 h-12 rounded-lg cursor-pointer border border-border" />
            <Input value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} maxLength={7} className="font-mono w-32" />
            <div className="flex gap-1.5 flex-wrap">
              {['#D6246E', '#E63946', '#F77F00', '#06A77D', '#118AB2', '#7209B7', '#1A1A2E'].map((c) => (
                <button key={c} onClick={() => setPrimaryColor(c)} className="w-8 h-8 rounded-full border-2 border-card shadow" style={{ backgroundColor: c }} aria-label={c} />
              ))}
            </div>
          </div>
        </Card>

        {/* Receipt details */}
        <Card className="p-4 space-y-3">
          <Label className="font-bold flex items-center gap-2"><Receipt className="w-4 h-4" /> {t('ownerBranding.receiptDetails')}</Label>
          <p className="text-xs text-muted-foreground">{t('ownerBranding.receiptHint')}</p>
          <div>
            <Label htmlFor="address" className="text-xs">{t('ownerBranding.address')}</Label>
            <Textarea id="address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={250} placeholder={t('ownerBranding.addressPlaceholder')} rows={2} />
            <p className="text-[10px] text-muted-foreground mt-1">{address.length}/250</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="phone" className="text-xs">{t('ownerBranding.contactPhone')}</Label>
              <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} placeholder="+8801XXXXXXXXX" />
            </div>
            <div>
              <Label htmlFor="vat" className="text-xs">{t('ownerBranding.vatNumber')}</Label>
              <Input id="vat" value={vatNumber} onChange={(e) => setVatNumber(e.target.value)} maxLength={40} placeholder="000123456-0202" className="font-mono" />
            </div>
          </div>
        </Card>

        {/* Pre-Order settings */}
        <Card className="p-4 space-y-3">
          <Label className="font-bold flex items-center gap-2"><Receipt className="w-4 h-4" /> {t('ownerBranding.preorderTitle')}</Label>
          <p className="text-xs text-muted-foreground">{t('ownerBranding.preorderHint')}</p>
          <div className="flex items-center gap-3">
            <input type="checkbox" id="preorder-enabled" checked={preorderEnabled}
              onChange={(e) => setPreorderEnabled(e.target.checked)} className="w-4 h-4 accent-primary" />
            <Label htmlFor="preorder-enabled" className="cursor-pointer text-sm">{t('ownerBranding.preorderEnable')}</Label>
          </div>
          <div>
            <Label htmlFor="lead-min" className="text-xs">{t('ownerBranding.leadTimeLabel')}</Label>
            <Input id="lead-min" type="number" min={5} max={720} value={preorderLeadMinutes}
              onChange={(e) => setPreorderLeadMinutes(Number(e.target.value) || 30)} />
            <p className="text-[10px] text-muted-foreground mt-1">{t('ownerBranding.leadTimeHint')}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="bkash" className="text-xs">{t('ownerBranding.bkashLabel')}</Label>
              <Input id="bkash" value={bkashNumber} onChange={(e) => setBkashNumber(e.target.value)}
                placeholder="01XXXXXXXXX" maxLength={20} className="font-mono" />
            </div>
            <div>
              <Label htmlFor="nagad" className="text-xs">{t('ownerBranding.nagadLabel')}</Label>
              <Input id="nagad" value={nagadNumber} onChange={(e) => setNagadNumber(e.target.value)}
                placeholder="01XXXXXXXXX" maxLength={20} className="font-mono" />
            </div>
          </div>
          <p className="text-xs bg-primary/5 p-2 rounded">{t('ownerBranding.paymentNote')}</p>
        </Card>

        {/* Happy Hour override */}
        <Card className="p-4 space-y-3">
          <Label className="font-bold flex items-center gap-2"><Clock className="w-4 h-4" /> {t('ownerBranding.happyHourTitle')}</Label>
          <p className="text-xs text-muted-foreground">{t('ownerBranding.happyHourHint')}</p>
          <div className="flex items-center justify-between bg-muted/50 rounded-lg p-3">
            <div>
              <Label className="text-sm">{t('ownerBranding.overrideLabel')}</Label>
              <p className="text-[10px] text-muted-foreground">{t('ownerBranding.overrideHint')}</p>
            </div>
            <Switch checked={hhOverride} onCheckedChange={setHhOverride} />
          </div>
          {hhOverride && (
            <>
              <div className="flex items-center gap-3">
                <Switch checked={hhEnabled} onCheckedChange={setHhEnabled} />
                <Label className="cursor-pointer text-sm">{t('ownerBranding.happyHourEnable')}</Label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">{t('ownerBranding.startTime')}</Label>
                  <Input type="time" value={hhStart} onChange={(e) => setHhStart(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs">{t('ownerBranding.endTime')}</Label>
                  <Input type="time" value={hhEnd} onChange={(e) => setHhEnd(e.target.value)} />
                </div>
              </div>
              <div>
                <Label className="text-xs">{t('ownerBranding.discountPercent')}</Label>
                <Input type="number" min={0} max={90} value={hhDiscount} onChange={(e) => setHhDiscount(Number(e.target.value) || 0)} />
              </div>
            </>
          )}
        </Card>

        {/* Domain card resumes */}
        <Card className="p-4 space-y-3">
          <Label className="font-bold flex items-center gap-2"><Globe className="w-4 h-4" /> {t('ownerBranding.customDomainTitle')}</Label>
          <p className="text-xs text-muted-foreground">
            <Trans i18nKey="ownerBranding.customDomainHint">
              Connect your own website (e.g. <code className="bg-muted px-1 rounded">mybiriyani.com</code>) so customers see your brand instead of our URL.
            </Trans>
          </p>
          <Input
            placeholder="mybiriyani.com"
            value={customDomain}
            onChange={(e) => setCustomDomain(e.target.value)}
            className="font-mono"
            maxLength={253}
          />

          {/* Domain Status Badge — only when a saved domain exists */}
          {savedDomain && (
            <div className={`rounded-lg p-3 border flex items-start gap-3 text-xs ${
              domainStatus?.status === 'active'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                : domainStatus?.status === 'pending'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400'
                : domainStatus?.status === 'failed'
                ? 'bg-destructive/10 border-destructive/30 text-destructive'
                : 'bg-muted/50 border-border text-muted-foreground'
            }`}>
              <div className="shrink-0 mt-0.5">
                {domainChecking ? <Loader2 className="w-4 h-4 animate-spin" />
                  : domainStatus?.status === 'active' ? <CheckCircle2 className="w-4 h-4" />
                  : domainStatus?.status === 'pending' ? <AlertTriangle className="w-4 h-4" />
                  : domainStatus?.status === 'failed' ? <XCircle className="w-4 h-4" />
                  : <Globe className="w-4 h-4" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold uppercase tracking-wider text-[10px] mb-0.5">
                  {domainChecking ? t('ownerBranding.domainStatusChecking')
                    : domainStatus?.status === 'active' ? t('ownerBranding.domainStatusActive')
                    : domainStatus?.status === 'pending' ? t('ownerBranding.domainStatusPending')
                    : domainStatus?.status === 'failed' ? t('ownerBranding.domainStatusFailed')
                    : t('ownerBranding.domainStatusUnknown')}
                </p>
                <p className="text-[11px] opacity-90 break-words">{domainStatus?.message || t('ownerBranding.domainCheckingMsg')}</p>
                {domainStatus?.resolvedIps?.length ? (
                  <p className="font-mono text-[10px] mt-1 opacity-70">→ {domainStatus.resolvedIps.join(', ')}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => recheckDomain()}
                className="shrink-0 p-1 rounded hover:bg-background/50"
                title={t('ownerBranding.recheck')}
                disabled={domainChecking}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${domainChecking ? 'animate-spin' : ''}`} />
              </button>
            </div>
          )}

          <div className="text-xs space-y-2 bg-muted/50 rounded-lg p-3 border border-border">
            <p className="font-bold text-foreground">{t('ownerBranding.setupSteps')}</p>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
              <li>{t('ownerBranding.step1')}</li>
              <li>
                {t('ownerBranding.step2Prefix')} <strong>{t('ownerBranding.step2Mid')}</strong> {t('ownerBranding.step2Suffix')}
                <div className="mt-1 ml-4 bg-card rounded p-2 font-mono text-[11px] flex items-center justify-between gap-2">
                  <span>Type: <strong>A</strong> · Name: <strong>@</strong> · Value: <strong>185.158.133.1</strong></span>
                  <button onClick={() => { navigator.clipboard.writeText('185.158.133.1'); toast({ title: t('ownerBranding.copied') }); }} className="shrink-0"><Copy className="w-3 h-3" /></button>
                </div>
                <div className="mt-1 ml-4 bg-card rounded p-2 font-mono text-[11px]">
                  Also add: Type: <strong>A</strong> · Name: <strong>www</strong> · Value: <strong>185.158.133.1</strong>
                </div>
              </li>
              <li>{t('ownerBranding.step3')}</li>
              <li>{t('ownerBranding.step4')}</li>
            </ol>
            {customDomain && (
              <a href={`https://${customDomain.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '')}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary font-semibold hover:underline pt-1">
                {t('ownerBranding.testDomain')} <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          <div className="text-xs bg-primary/5 rounded-lg p-3 border border-primary/20">
            <p className="font-bold text-foreground mb-1">{t('ownerBranding.freeSubdomainTitle')}</p>
            <p className="text-muted-foreground">
              {t('ownerBranding.freeSubdomainHint')} <code className="bg-card px-1.5 py-0.5 rounded font-mono">{restaurant.slug}.yourapp.com</code> {t('ownerBranding.freeSubdomainSuffix')}
            </p>
          </div>
        </Card>

        {/* Location & Weather suggestions */}
        <Card className="p-4 space-y-3">
          <div>
            <Label className="font-bold flex items-center gap-2"><MapPin className="w-4 h-4" /> {t('ownerBranding.locationWeather')}</Label>
            <p className="text-xs text-muted-foreground mt-1">{t('ownerBranding.locationHint')}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-xs">{t('ownerBranding.latitude')}</Label>
              <Input value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="23.8103" />
            </div>
            <div>
              <Label className="text-xs">{t('ownerBranding.longitude')}</Label>
              <Input value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="90.4125" />
            </div>
          </div>
          <Button type="button" variant="outline" onClick={detectLocation} disabled={locating} className="w-full">
            {locating ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <MapPin className="w-4 h-4 mr-2" />}
            {locating ? t('ownerBranding.detecting') : t('ownerBranding.useGPS')}
          </Button>
          <div className="flex items-center justify-between border-t pt-3">
            <div>
              <Label className="text-sm flex items-center gap-1.5"><Cloud className="w-3.5 h-3.5" /> {t('ownerBranding.weatherSuggestions')}</Label>
              <p className="text-[11px] text-muted-foreground">{t('ownerBranding.weatherSuggestionsHint')}</p>
            </div>
            <Switch checked={weatherEnabled} onCheckedChange={setWeatherEnabled} />
          </div>
        </Card>

        {/* Google Review Booster */}
        <Card className="p-4 space-y-3">
          <div>
            <Label className="font-bold flex items-center gap-2"><Star className="w-4 h-4" style={{ color: '#FFB800' }} fill="#FFB800" /> {t('ownerBranding.googleReviewBooster')}</Label>
            <p className="text-xs text-muted-foreground mt-1">{t('ownerBranding.googleReviewHint')}</p>
          </div>
          <div className="rounded-xl border-2 border-primary/30 bg-primary/5 p-3 space-y-2">
            <Label className="text-sm font-bold flex items-center gap-1.5">
              {t('ownerBranding.googlePlaceId')} <span className="text-[10px] font-normal text-muted-foreground">{t('ownerBranding.placeIdSuffix')}</span>
            </Label>
            <Input
              value={googlePlaceId}
              onChange={(e) => setGooglePlaceId(e.target.value)}
              placeholder={t('ownerBranding.placeIdPlaceholder')}
              className="font-mono text-sm h-11 bg-background"
            />
            {googlePlaceId && !isLikelyValidPlaceId(googlePlaceId) && (
              <p className="text-[11px] text-destructive font-semibold">{t('ownerBranding.placeIdInvalid')}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a href="https://www.google.com/maps" target="_blank" rel="noreferrer"
                className="text-[11px] inline-flex items-center gap-1 px-2 py-1 rounded-md bg-background border border-border hover:border-primary transition">
                <ExternalLink className="w-3 h-3" /> {t('ownerBranding.openGoogleMaps')}
              </a>
              <a href="https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder" target="_blank" rel="noreferrer"
                className="text-[11px] inline-flex items-center gap-1 px-2 py-1 rounded-md bg-background border border-border hover:border-primary transition">
                <ExternalLink className="w-3 h-3" /> {t('ownerBranding.placeIdFinder')}
              </a>
            </div>
            <details className="text-[11px] text-muted-foreground pt-1">
              <summary className="cursor-pointer font-semibold text-foreground hover:text-primary">{t('ownerBranding.howToFind')}</summary>
              <ol className="list-decimal list-inside space-y-1 mt-2 pl-1 leading-relaxed">
                <li><Trans i18nKey="ownerBranding.howStep1" components={{ b: <b /> }} /></li>
                <li><Trans i18nKey="ownerBranding.howStep2" components={{ b: <b /> }} /></li>
                <li><Trans i18nKey="ownerBranding.howStep3" components={{ b: <b /> }} /></li>
              </ol>
            </details>
          </div>
          <div>
            <Label className="text-xs">{t('ownerBranding.minStars')}</Label>
            <div className="flex gap-1 mt-1">
              {[3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => setGoogleThreshold(n)}
                  className={`flex-1 h-10 rounded-lg border-2 font-bold text-sm transition ${
                    googleThreshold === n ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background text-muted-foreground'
                  }`}>
                  {n}★+
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">{t('ownerBranding.minStarsHint')}</p>
          </div>
          <Button type="button" variant="outline" size="sm"
            disabled={!isLikelyValidPlaceId(googlePlaceId)}
            onClick={() => window.open(buildGoogleReviewUrl(googlePlaceId), '_blank')}
            className="w-full">
            <ExternalLink className="w-4 h-4 mr-2" /> {t('ownerBranding.testRedirect')}
          </Button>
        </Card>

        <Button size="lg" className="w-full" onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />{t('ownerBranding.saving')}</> : t('ownerBranding.saveBranding')}
        </Button>
      </div>
    </div>
  );
};

export default Branding;
