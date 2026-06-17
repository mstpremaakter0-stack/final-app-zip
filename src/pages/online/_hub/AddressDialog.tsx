import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { usePublicOnlineRestaurants, haversineKm, useOrderStatuses, usePublicOnlineMenuItems } from '@/hooks/useOnlineDelivery';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Search, MapPin, Home, Ticket, ClipboardList, User, Star,
  Utensils, Coffee, ShoppingBasket, Apple, Pill, Cake, Pizza, Gift, Flower2,
  Download, Smartphone, Share2, X, Plus, Trash2, Wallet,
  Settings, MessageCircle, Heart, FileText, MessageSquare, HelpCircle, Headphones,
  UserPlus, Store, Bike, Award, Leaf, Gamepad2, LogOut, Shield,
} from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { SmartImage } from '@/components/SmartImage';
import { useInfiniteList } from '@/hooks/useInfiniteList';
import { useTrapBack } from '@/hooks/useTrapBack';
import { getRecentOrderCodes, removeRecentOrderCode } from '@/lib/customerOrderHistory';
import {
  getWallet, claimCoupon, setActiveCoupon, getActiveCoupon, getCheckin, performCheckIn, canCheckInToday,
} from '@/lib/customerCoupons';
import { getAddresses, saveAddress, deleteAddress, buildAddressString, type SavedAddress } from '@/lib/customerAddresses';
import { useCustomerAddresses, useSaveAddress, useDeleteAddress, useSetDefaultAddress, type CustomerAddress } from '@/hooks/useCustomerAddresses';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getCustomerAccount, clearCustomerAccount } from '@/lib/customerAccount';
import { useAuth } from '@/hooks/useAuth';
import SmartRecommendations from '@/components/online/SmartRecommendations';
import CategoryRecommendations from '@/components/online/CategoryRecommendations';
import YouMightLikeSection from '@/components/online/YouMightLikeSection';
import PersonalizedHomeFeed from '@/components/online/PersonalizedHomeFeed';
import SmartSearchBar from '@/components/online/SmartSearchBar';
import DiscoveryFeed from '@/components/online/DiscoveryFeed';
import { useCustomerAccount } from '@/hooks/useCustomerAccount';
import CustomerSignupModal from '@/components/customer/CustomerSignupModal';
import { MyDevicesDialog } from '@/components/online/MyDevicesDialog';
import CustomerSettingsSheet from '@/components/customer/CustomerSettingsSheet';
import { useEngagementSettings } from '@/hooks/useEngagement';
import { useMyOnlineOrders } from '@/hooks/useOnlineReviews';
import { useWishlist } from '@/hooks/useWishlist';
import { useCustomerCart } from '@/lib/customerCart';
import { CATEGORIES, CAT_ITEM_REGEX, STATUS_LABEL, hasCat, type Tab } from './shared';

export default function AddressDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const { user } = useAuth();
  const { data: addresses = [] } = useCustomerAddresses();
  const saveAddr = useSaveAddress();
  const delAddr = useDeleteAddress();
  const setDefault = useSetDefaultAddress();

  const emptyForm: Partial<CustomerAddress> = {
    label: 'Home', customer_name: '', phone: '',
    house: '', road: '', area: '', thana: '', district: '',
    postcode: '', landmark: '', latitude: null, longitude: null, is_default: false,
  };
  const [form, setForm] = useState<Partial<CustomerAddress>>(emptyForm);
  const [locating, setLocating] = useState(false);

  useEffect(() => { if (open) setForm(emptyForm); /* eslint-disable-next-line */ }, [open]);

  const detectLocation = () => {
    if (!navigator.geolocation) { toast.error('Browser lacks location support'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&accept-language=bn,en&addressdetails=1`);
          const data = await res.json();
          const a = data?.address || {};
          setForm((f) => ({
            ...f,
            latitude: lat, longitude: lng,
            house: f.house || a.house_number || '',
            road: f.road || a.road || a.pedestrian || '',
            area: f.area || a.neighbourhood || a.quarter || a.village || a.hamlet || a.suburb || '',
            thana: f.thana || a.city_district || a.town || a.municipality || '',
            district: f.district || a.state_district || a.county || a.city || a.state || '',
            postcode: f.postcode || a.postcode || '',
          }));
          toast.success('Location found — Edit if needed');
        } catch {
          setForm((f) => ({ ...f, latitude: lat, longitude: lng }));
          toast.success('GPS Saved (Type address))');
        } finally { setLocating(false); }
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === 1 ? 'Location permission needed' : 'Could not get location');
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
    );
  };

  const add = async () => {
    if (!form.label) { toast.error('Add label (e.g., Home/Office))'); return; }
    if (!form.district || !form.thana) { toast.error('Enter District & Thana'); return; }
    if (!form.road && !form.area && !form.house) { toast.error('Enter house/road/area'); return; }
    try {
      await saveAddr.mutateAsync(form);
      setForm(emptyForm);
      toast.success('Address saved');
    } catch (e: any) { toast.error(e?.message || 'Save Failed'); }
  };

  // Not logged in → prompt login (so addresses sync with profile)
  if (!user) {
    return (
      <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>My Addresses</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2 text-center">
            <p className="text-sm text-muted-foreground">
              Log in to save address. With login, profile — See the same address from both places.
            </p>
            <Button className="w-full" onClick={() => { onClose(); nav('/order/account?redirect=/order'); }}>
              Login / Sign Up
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>My Addresses ({addresses.length})</DialogTitle></DialogHeader>

        <div className="space-y-2 max-h-56 overflow-auto">
          {addresses.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No address found</p>}
          {addresses.map((a) => (
            <div key={a.id} className="flex items-start gap-2 p-2 border rounded">
              <MapPin className="h-4 w-4 mt-0.5 text-yellow-600 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium flex items-center gap-1">
                  {a.is_default && <Star className="h-3 w-3 text-amber-500 fill-amber-500" />}
                  {a.label}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {[a.house, a.road, a.area, a.thana, a.district, a.postcode].filter(Boolean).join(', ')}
                </p>
                {a.phone && <p className="text-[10px] text-muted-foreground">📞 {a.phone}</p>}
                {a.latitude && a.longitude && (
                  <a
                    href={`https://www.google.com/maps?q=${a.latitude},${a.longitude}`}
                    target="_blank"
                    rel="noopener"
                    className="text-[10px] text-primary hover:underline inline-flex items-center gap-0.5 mt-0.5"
                  >
                    <MapPin className="h-2.5 w-2.5" /> Google Maps View in
                  </a>
                )}
              </div>
              <div className="flex flex-col gap-1">
                {!a.is_default && (
                  <button onClick={() => setDefault.mutate(a.id)} className="text-amber-500" title="Default">
                    <Star className="h-4 w-4" />
                  </button>
                )}
                <button onClick={() => { if (confirm('Delete??')) delAddr.mutate(a.id); }} className="text-red-500">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-3 border-t pt-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">Add new address</p>
            <button
              type="button"
              onClick={detectLocation}
              disabled={locating}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2 py-1 rounded-full disabled:opacity-60"
            >
              <MapPin className="h-3 w-3" />
              {locating ? 'Searching…' : 'Current Location'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div><Label className="text-xs">Label *</Label><Input value={form.label || ''} placeholder="Home / Office" onChange={(e) => setForm({ ...form, label: e.target.value })} /></div>
            <div><Label className="text-xs">Phone</Label><Input value={form.phone || ''} placeholder="017xxxxxxxx" onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          </div>
          <div><Label className="text-xs">Recipient Name</Label><Input value={form.customer_name || ''} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} /></div>

          <div className="grid grid-cols-2 gap-2">
            <div><Label className="text-xs">District *</Label><Input value={form.district || ''} placeholder="e.g. Bogura" onChange={(e) => setForm({ ...form, district: e.target.value })} /></div>
            <div><Label className="text-xs">Upazila *</Label><Input value={form.thana || ''} placeholder="E.g. Sadar" onChange={(e) => setForm({ ...form, thana: e.target.value })} /></div>
          </div>
          <div><Label className="text-xs">Area/Neighborhood</Label><Input value={form.area || ''} placeholder="e.g., Jaleshwaritala" onChange={(e) => setForm({ ...form, area: e.target.value })} /></div>

          <div className="grid grid-cols-2 gap-2">
            <div><Label className="text-xs">House / Holding No.</Label><Input value={form.house || ''} placeholder="House 12" onChange={(e) => setForm({ ...form, house: e.target.value })} /></div>
            <div><Label className="text-xs">Road No.</Label><Input value={form.road || ''} placeholder="Road 4" onChange={(e) => setForm({ ...form, road: e.target.value })} /></div>
            <div><Label className="text-xs">Postal Code</Label><Input value={form.postcode || ''} inputMode="numeric" placeholder="5800" onChange={(e) => setForm({ ...form, postcode: e.target.value })} /></div>
            <div><Label className="text-xs">Sign</Label><Input value={form.landmark || ''} placeholder="Near Mosque" onChange={(e) => setForm({ ...form, landmark: e.target.value })} /></div>
          </div>

          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" className="h-4 w-4" checked={!!form.is_default} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} />
            Set as default address
          </label>

          {form.latitude && form.longitude && (
            <p className="text-[10px] text-green-600 flex items-center gap-1">
              ✅ GPS Saved · Rider will find your house directly on Google Maps
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Closed</Button>
          <Button onClick={add} disabled={saveAddr.isPending}><Plus className="h-4 w-4 mr-1" /> Add</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------- Help & Feedback / Customer Support -------------------- */
