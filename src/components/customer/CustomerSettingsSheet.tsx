import { useEffect, useState } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { ChevronRight, Trash2, Wifi, Activity, Shield, FileText, Share2, Settings as SettingsIcon, Info, Phone, Image as ImageIcon } from 'lucide-react';
import { toast } from 'sonner';
import { useCustomerAppSettings } from '@/hooks/useCustomerAppSettings';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

const LS_SENIOR = 'flavor_senior_mode';
const LS_WIFI = 'flavor_wifi_autoupdate';
const LS_SHOW_IMAGES = 'flavor_show_images';

export default function CustomerSettingsSheet({ open, onOpenChange }: Props) {
  const { data: cfg } = useCustomerAppSettings();
  const [senior, setSenior] = useState(false);
  const [wifiAuto, setWifiAuto] = useState(true);
  const [showImages, setShowImages] = useState(true);

  useEffect(() => {
    setSenior(localStorage.getItem(LS_SENIOR) === '1');
    const w = localStorage.getItem(LS_WIFI);
    setWifiAuto(w === null ? true : w === '1');
    const img = localStorage.getItem(LS_SHOW_IMAGES);
    setShowImages(img === null ? true : img === '1');
  }, [open]);

  const toggleSenior = (v: boolean) => {
    setSenior(v);
    localStorage.setItem(LS_SENIOR, v ? '1' : '0');
    document.documentElement.style.fontSize = v ? '18px' : '';
    toast.success(v ? 'বড় ফন্ট মোড চালু' : 'বড় ফন্ট মোড বন্ধ');
  };
  const toggleWifi = (v: boolean) => {
    setWifiAuto(v);
    localStorage.setItem(LS_WIFI, v ? '1' : '0');
  };
  const toggleImages = (v: boolean) => {
    setShowImages(v);
    localStorage.setItem(LS_SHOW_IMAGES, v ? '1' : '0');
    window.location.reload();
  };

  const clearCache = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      const { userKey } = await import('@/lib/userScope');
      ['flavor_recent_orders', 'flavor_cart', 'flavor_addresses_cache'].forEach((k) => {
        localStorage.removeItem(k);
        localStorage.removeItem(userKey(k));
      });
      toast.success('ক্যাশ পরিষ্কার হয়েছে');
    } catch {
      toast.error('ক্যাশ পরিষ্কার করতে সমস্যা হয়েছে');
    }
  };

  const netDiag = async () => {
    const t0 = Date.now();
    try {
      await fetch(window.location.origin + '/manifest.webmanifest', { cache: 'no-store' });
      toast.success(`নেটওয়ার্ক ঠিক আছে · ${Date.now() - t0}ms`);
    } catch {
      toast.error('নেটওয়ার্ক সমস্যা');
    }
  };

  const Row = ({ icon: Icon, emoji, label, right, onClick, sub }: any) => (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-gray-50 active:bg-gray-100 transition-colors"
    >
      {emoji ? (
        <span className="text-base w-4 text-center shrink-0">{emoji}</span>
      ) : Icon ? (
        <Icon className="h-4 w-4 text-gray-500 shrink-0" />
      ) : null}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900">{label}</p>
        {sub && <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>}
      </div>
      {right ?? <ChevronRight className="h-4 w-4 text-gray-400" />}
    </button>
  );

  // Defaults so the sheet still renders if cfg hasn't loaded yet
  const c = cfg ?? {
    senior_mode_enabled: true, show_images_enabled: true, cache_clear_enabled: true,
    wifi_autoupdate_enabled: true, network_diag_enabled: true, privacy_enabled: true,
    data_collection_enabled: true, third_party_enabled: true, general_enabled: true,
    about_enabled: true, hotline_enabled: true,
    app_version: 'v1.0.0', hotline_phone: '16263',
    about_text: 'Flavor অনলাইন ডেলিভারি',
    privacy_text: 'শীঘ্রই আসছে', data_collection_text: 'শীঘ্রই আসছে',
    third_party_text: 'শীঘ্রই আসছে', general_text: 'শীঘ্রই আসছে',
    senior_mode_label: 'বড়দের ভার্সন', senior_mode_sub: 'ফন্ট বড় ও ফিচার সহজ',
    show_images_label: 'ছবি প্রদর্শন', cache_clear_label: 'ক্যাশ পরিষ্কার করুন',
    wifi_autoupdate_label: 'WiFi-তে অটো আপডেট', network_diag_label: 'নেটওয়ার্ক ডায়াগনস্টিক',
    privacy_label: 'প্রাইভেসি ম্যানেজমেন্ট', data_collection_label: 'ব্যক্তিগত তথ্য সংগ্রহ তালিকা',
    third_party_label: 'তৃতীয় পক্ষের তথ্য শেয়ারিং', general_label: 'সাধারণ',
    general_sub: 'চ্যাট, রিকোয়েস্ট সেটিংস ইত্যাদি',
    about_label: 'Flavor সম্পর্কে', hotline_label: 'হটলাইন',
  } as any;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 bg-gray-50">
        <SheetHeader className="px-4 py-4 bg-white border-b">
          <SheetTitle className="text-center text-base font-bold">⚙️ সেটিংস</SheetTitle>
        </SheetHeader>

        <div className="overflow-y-auto h-[calc(100vh-60px)] pb-10">
          {(c.senior_mode_enabled || c.show_images_enabled) && (
            <div className="mt-3 mx-3 bg-white rounded-2xl overflow-hidden divide-y divide-gray-100">
              {c.senior_mode_enabled && (
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900">{c.senior_mode_label}</p>
                    {c.senior_mode_sub && <p className="text-[11px] text-muted-foreground mt-0.5">{c.senior_mode_sub}</p>}
                  </div>
                  <Switch checked={senior} onCheckedChange={toggleSenior} />
                </div>
              )}
              {c.show_images_enabled && (
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <ImageIcon className="h-4 w-4 text-gray-500 shrink-0" />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-900">{c.show_images_label}</p>
                  </div>
                  <Switch checked={showImages} onCheckedChange={toggleImages} />
                </div>
              )}
            </div>
          )}

          <div className="mt-3 mx-3 bg-white rounded-2xl overflow-hidden divide-y divide-gray-100">
            {c.cache_clear_enabled && <Row icon={Trash2} label={c.cache_clear_label} onClick={clearCache} />}
            {c.wifi_autoupdate_enabled && (
              <div className="flex items-center gap-3 px-4 py-3.5">
                <Wifi className="h-4 w-4 text-gray-500 shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">{c.wifi_autoupdate_label}</p>
                </div>
                <Switch checked={wifiAuto} onCheckedChange={toggleWifi} />
              </div>
            )}
            {c.network_diag_enabled && <Row icon={Activity} label={c.network_diag_label} onClick={netDiag} />}
            {c.privacy_enabled && <Row emoji={(c as any).privacy_icon || '🛡️'} icon={Shield} label={c.privacy_label} onClick={() => toast.info(c.privacy_text)} />}
            {c.data_collection_enabled && <Row emoji={(c as any).data_collection_icon || '📋'} icon={FileText} label={c.data_collection_label} onClick={() => toast.info(c.data_collection_text)} />}
            {c.third_party_enabled && <Row emoji={(c as any).third_party_icon || '🔗'} icon={Share2} label={c.third_party_label} onClick={() => toast.info(c.third_party_text)} />}
            {c.general_enabled && <Row icon={SettingsIcon} label={c.general_label} sub={c.general_sub} onClick={() => toast.info(c.general_text)} />}
          </div>

          {(c.about_enabled || c.hotline_enabled) && (
            <div className="mt-3 mx-3 bg-white rounded-2xl overflow-hidden divide-y divide-gray-100">
              {c.about_enabled && <Row icon={Info} label={c.about_label} sub={c.app_version} onClick={() => toast.info(c.about_text)} />}
              {c.hotline_enabled && (
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <Phone className="h-4 w-4 text-gray-500 shrink-0" />
                  <p className="text-sm font-medium text-gray-900 flex-1">{c.hotline_label}</p>
                  <a href={`tel:${c.hotline_phone}`} className="text-sm font-bold text-gray-900">{c.hotline_phone}</a>
                </div>
              )}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
