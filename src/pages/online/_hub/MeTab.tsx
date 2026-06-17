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
import { useMyWalletLoyalty } from '@/hooks/useMyWalletLoyalty';
import CustomerSignupModal from '@/components/customer/CustomerSignupModal';
import { MyDevicesDialog } from '@/components/online/MyDevicesDialog';
import CustomerSettingsSheet from '@/components/customer/CustomerSettingsSheet';
import { useEngagementSettings } from '@/hooks/useEngagement';
import { useMyOnlineOrders } from '@/hooks/useOnlineReviews';
import { useWishlist } from '@/hooks/useWishlist';
import { useCustomerCart } from '@/lib/customerCart';
import { CATEGORIES, CAT_ITEM_REGEX, STATUS_LABEL, hasCat, type Tab } from './shared';
import AddressDialog from './AddressDialog';
import HelpFeedbackDialog from './HelpFeedbackDialog';

export default function MeTab({ setTab, restaurants }: { setTab: (t: Tab) => void; restaurants: any[] }) {
  const navigate = useNavigate();
  const { data: engagementSettings } = useEngagementSettings();
  const { available, canInstall, promptInstall } = usePWAInstall();
  const localCheckin = getCheckin();
  const localWallet = getWallet();
  const localCodes = getRecentOrderCodes();
  const [addrOpen, setAddrOpen] = useState(false);
  const [signupOpen, setSignupOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const localAccount = getCustomerAccount();
  const { user } = useAuth();
  const { data: customerProfile } = useCustomerAccount();
  const { data: walletLoyalty } = useMyWalletLoyalty();
  const { data: serverOrders = [] } = useMyOnlineOrders();
  const { data: wishlist = [] } = useWishlist();
  const { data: serverAddresses = [] } = useCustomerAddresses();

  // When logged in, prefer server-side data so account follows the user across devices.
  const checkin = localCheckin;
  const wallet = localWallet;
  // Server-side loyalty points (from customer_wallets table); null = not yet loaded
  const serverPoints = user && walletLoyalty?.wallet ? Number(walletLoyalty.wallet.points_balance ?? 0) : null;
  const ordersCount = user ? serverOrders.length : localCodes.length;
  const wishlistCount = wishlist.length;
  const addressesCount = serverAddresses.length;
  const codes = user
    ? serverOrders.map((o: any) => o.order_code).filter(Boolean)
    : localCodes;

  const account = user
    ? (() => { const dispEmail = (user.email || '').replace(/\+(online|rider|entry)@/, '@'); return { name: customerProfile?.name || dispEmail.split('@')[0] || '', phone: customerProfile?.phone || '', email: dispEmail }; })()
    : localAccount;
  const setAccount = (_: any) => {};

  // Past items: from server orders if logged in, else from localStorage codes
  const { data: pastItems = [] } = useQuery({
    queryKey: ['me-past-items', user?.id || 'guest', codes.join(',')],
    enabled: user ? serverOrders.length > 0 : codes.length > 0,
    staleTime: 5 * 60_000, gcTime: 10 * 60_000,
    queryFn: async () => {
      // Logged in → use already-fetched server orders
      if (user) {
        const flat: any[] = [];
        const seen = new Set<string>();
        serverOrders.forEach((o: any) => {
          (o.items || []).forEach((it: any) => {
            const key = `${o.restaurant_id}::${it.name}`;
            if (!seen.has(key)) {
              seen.add(key);
              flat.push({ ...it, restaurant_id: o.restaurant_id });
            }
          });
        });
        return flat.slice(0, 8);
      }
      const { data } = await supabase
        .from('online_orders')
        .select('items,restaurant_id')
        .in('order_code', codes);
      const flat: any[] = [];
      const seen = new Set<string>();
      (data || []).forEach((o: any) => {
        (o.items || []).forEach((it: any) => {
          const key = `${o.restaurant_id}::${it.name}`;
          if (!seen.has(key)) {
            seen.add(key);
            flat.push({ ...it, restaurant_id: o.restaurant_id });
          }
        });
      });
      return flat.slice(0, 8);
    },
  });


  // Recommend a few restaurants for "You might also like"
  const recommended = restaurants.slice(0, 6);

  const onShare = async () => {
    const url = `${window.location.origin}/order`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Flavor Food Delivery', url }); }
      catch { /* user cancelled */ }
    } else {
      await navigator.clipboard.writeText(url);
      toast.success('Link Copied');
    }
  };

  const initials = (account?.name || account?.email || 'G').trim().charAt(0).toUpperCase();
  const displayName = account?.name || (account?.email ? account.email.split('@')[0] : 'Guest');

  // Icon grid item helper
  const IconTile = ({ icon: Icon, label, onClick, color = 'text-yellow-600 bg-yellow-100' }: any) => (
    <button onClick={onClick} className="flex flex-col items-center gap-1.5 active:scale-95 transition">
      <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${color}`}>
        <Icon className="h-5 w-5" />
      </div>
      <span className="text-[11px] text-gray-700 text-center leading-tight">{label}</span>
    </button>
  );

  return (
    <div className="pb-6 bg-muted/30 min-h-screen">
      {/* Header */}
      <div className="bg-gradient-to-b from-gray-100 to-muted/30 px-4 pt-5 pb-12">
        <div className="flex items-center gap-3">
          <button
            onClick={() => !account && navigate('/order/account?mode=signup')}
            className="w-14 h-14 rounded-full bg-gradient-to-br from-yellow-300 to-orange-300 flex items-center justify-center text-white text-xl font-bold shadow"
          >
            {account ? initials : '👤'}
          </button>
          <div className="flex-1 min-w-0">
            <p className="font-extrabold text-lg truncate">{displayName}</p>
            {account ? (
              <p className="text-[11px] text-muted-foreground truncate">
                {account.phone} · <button onClick={async () => { clearCustomerAccount(); await supabase.auth.signOut(); toast.success('Logged Out'); }} className="text-primary">Log Out</button>
              </p>
            ) : (
              <button onClick={() => navigate('/order/account?mode=signup')} className="text-xs text-primary font-semibold inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                Sign up / Log in before ordering
              </button>
            )}
          </div>
          <Link to="/order/more" className="w-9 h-9 rounded-full bg-white flex items-center justify-center shadow-sm" aria-label="More">
            <span className="text-base">⋯</span>
          </Link>
          <button onClick={() => setSettingsOpen(true)} className="w-9 h-9 rounded-full bg-white flex items-center justify-center shadow-sm" aria-label="Settings">
            <Settings className="h-4 w-4 text-gray-700" />
          </button>
          <Link to="/order" className="relative w-9 h-9 rounded-full bg-white flex items-center justify-center shadow-sm">
            <MessageCircle className="h-4 w-4 text-gray-700" />
            {codes.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white">
                {codes.length > 99 ? '99+' : codes.length}
              </span>
            )}
          </Link>
        </div>

        {/* Promo banner */}
        <button onClick={() => setTab('coupons')} className="mt-4 w-full flex items-center gap-2 bg-pink-50 rounded-full pl-3 pr-1 py-1.5 active:scale-[0.98]">
          <span className="text-[10px] font-bold text-pink-600 bg-pink-200 rounded-md px-1.5 py-0.5">Coupon</span>
          <span className="text-xs text-gray-700 flex-1 text-left truncate">Get daily coupons · Max ৳20 off</span>
          <span className="text-[11px] font-bold text-white bg-gradient-to-r from-pink-500 to-red-500 rounded-full px-3 py-1.5">Claim Free</span>
        </button>
      </div>

      <div className="-mt-8 px-4 space-y-3 relative">
        {/* My Assets */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-4">
            <p className="text-sm font-bold mb-3">My Assets</p>
            <div className="grid grid-cols-4 gap-2 text-center">
              <button onClick={() => setTab('coupons')}>
                <p className="text-xl font-extrabold">{wallet.length}<span className="text-xs font-normal text-muted-foreground ml-0.5">Tee</span></p>
                <p className="text-[11px] text-muted-foreground">Coupon</p>
              </button>
              <button onClick={() => setTab('coupons')}>
                <p className="text-xl font-extrabold">৳{serverPoints !== null ? serverPoints : checkin.balance}</p>
                <p className="text-[11px] text-muted-foreground">{serverPoints !== null ? 'Points' : 'Balance'}</p>
              </button>
              <button onClick={() => setTab('coupons')}>
                <p className="text-xl font-extrabold">{checkin.streak}<span className="text-xs font-normal text-muted-foreground ml-0.5">Day</span></p>
                <p className="text-[11px] text-muted-foreground">Streak</p>
              </button>
              <button onClick={() => setTab('orders')}>
                <p className="text-xl font-extrabold">{ordersCount}</p>
                <p className="text-[11px] text-muted-foreground">Order</p>
              </button>
            </div>
          </CardContent>
        </Card>


        {/* Pending coupon banner */}
        {wallet.length > 0 && (
          <button onClick={() => setTab('coupons')} className="w-full">
            <div className="flex items-center gap-2 bg-pink-50 rounded-2xl p-3 border border-pink-100">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-pink-400 to-red-400 flex items-center justify-center text-white">
                <Ticket className="h-5 w-5" />
              </div>
              <p className="text-xs flex-1 text-left">
                <span className="font-bold text-pink-600">৳{wallet.reduce((s, c: any) => s + (c.off || 0), 0)}</span>
                <span className="text-gray-600"> Awaiting coupon use</span>
              </p>
              <span className="text-xs text-gray-600">View ›</span>
            </div>
          </button>
        )}

        {/* My Favorites */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-4">
            <p className="text-sm font-bold mb-3">My Likes</p>
            {pastItems.length === 0 ? (
              <div className="flex items-center gap-3 py-2">
                <p className="text-xs text-muted-foreground flex-1">No favorites yet — Place Order</p>
                <Button size="sm" onClick={() => setTab('home')} className="rounded-full bg-yellow-400 hover:bg-yellow-500 text-gray-900 h-8">
                  <Plus className="h-3 w-3 mr-1" /> Search
                </Button>
              </div>
            ) : (
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
                {pastItems.map((it: any, i: number) => (
                  <Link key={i} to={`/order/r/${restaurants.find((r) => r.id === it.restaurant_id)?.slug || ''}`} className="shrink-0 w-20 text-center">
                    <div className="w-20 h-20 rounded-xl overflow-hidden bg-muted mb-1">
                      {it.image ? (
                        <SmartImage src={it.image} alt={it.name} preset="card" className="w-full h-full object-cover" />
                      ) : <div className="w-full h-full flex items-center justify-center text-2xl">🍔</div>}
                    </div>
                    <p className="text-[10px] truncate">{it.name}</p>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* My Wallet */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-bold">My Wallet</p>
              <button onClick={() => setTab('coupons')} className="text-xs text-muted-foreground">See All ›</button>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <button onClick={() => setTab('coupons')} className="active:scale-95 transition">
                <p className="text-base font-extrabold text-pink-600">{wallet.length}</p>
                <p className="text-[10px] text-muted-foreground">Claim Remaining</p>
                <p className="text-[9px] text-orange-500 font-semibold mt-0.5">{wallet.length > 0 ? 'Claim now' : 'Empty'}</p>
              </button>
              <button onClick={() => setTab('coupons')} className="active:scale-95 transition">
                <p className="text-base font-extrabold">{serverPoints !== null ? serverPoints : checkin.balance}</p>
                <p className="text-[10px] text-muted-foreground">Credit</p>
                <p className="text-[9px] text-muted-foreground mt-0.5">Points</p>
              </button>
              <button
                onClick={() => navigate('/order/account')}
                className="active:scale-95 transition"
              >
                <p className="text-base font-extrabold">{user ? '✓' : '—'}</p>
                <p className="text-[10px] text-muted-foreground">Verify</p>
                <p className="text-[9px] text-muted-foreground mt-0.5">{user ? 'Done' : 'Login'}</p>
              </button>
              <button onClick={() => setTab('orders')} className="active:scale-95 transition">
                <p className="text-base font-extrabold">{ordersCount}</p>
                <p className="text-[10px] text-muted-foreground">Order</p>
                <p className="text-[9px] text-yellow-600 font-semibold mt-0.5">Total</p>
              </button>
            </div>
          </CardContent>
        </Card>

        {/* My Functions */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-4">
            <p className="text-sm font-bold mb-3">My Features</p>
            <div className="grid grid-cols-4 gap-y-4">
              <IconTile icon={MapPin} label={`My Addresses${user && addressesCount ? ` (${addressesCount})` : ''}`} onClick={() => user ? navigate('/order/account') : navigate('/order/account?mode=signup')} />
              <IconTile icon={ClipboardList} label={`Order History${ordersCount ? ` (${ordersCount})` : ''}`} onClick={() => setTab('orders')} />
              <IconTile icon={FileText} label="Receipt" onClick={() => setTab('orders')} />
              <IconTile icon={MessageSquare} label="My Reviews" onClick={() => navigate('/order/my-reviews')} />
              <IconTile icon={Ticket} label={`Coupon${wallet.length ? ` (${wallet.length})` : ''}`} onClick={() => setTab('coupons')} />
              <IconTile icon={Star} label="Favorites" onClick={() => user ? navigate('/order/account') : navigate('/order/account?mode=signup')} />
              <IconTile icon={Heart} label={`Liked${user && wishlistCount ? ` (${wishlistCount})` : ''}`} onClick={() => user ? navigate('/order/account') : navigate('/order/account?mode=signup')} />
              <IconTile icon={Utensils} label="Menu" onClick={() => setTab('home')} />
            </div>
          </CardContent>
        </Card>


        {/* My Services */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-4">
            <p className="text-sm font-bold mb-3">My Service</p>
            <div className="grid grid-cols-4 gap-y-4">
              <IconTile icon={HelpCircle} label="Help & Feedback" onClick={() => setHelpOpen(true)} color="text-orange-500 bg-orange-50" />
              <IconTile icon={Headphones} label="Customer Support" onClick={() => setHelpOpen(true)} color="text-orange-500 bg-orange-50" />
              {user && (
                <IconTile icon={Shield} label="My Devices" onClick={() => setDevicesOpen(true)} color="text-blue-600 bg-blue-50" />
              )}
            </div>
          </CardContent>
        </Card>

        {/* More */}
        <Card className="border-0 shadow-sm rounded-2xl">
          <CardContent className="p-4">
            <p className="text-sm font-bold mb-3">More Like This</p>
            <div className="grid grid-cols-4 gap-y-4">
              {engagementSettings?.referral_enabled && <IconTile icon={Gift} label={engagementSettings.referral_label || 'Invite friend'} onClick={() => navigate('/order/invite')} color="text-yellow-600 bg-yellow-100" />}
              {engagementSettings?.registration_enabled && <IconTile icon={Store} label={engagementSettings.registration_label || 'Restaurant registration'} onClick={() => navigate('/order/register-restaurant')} color="text-yellow-600 bg-yellow-100" />}
              {engagementSettings?.rider_enabled && <IconTile icon={Bike} label={engagementSettings.rider_label || 'Hire Rider'} onClick={() => navigate('/order/become-rider')} color="text-yellow-600 bg-yellow-100" />}
              {engagementSettings?.partner_enabled && <IconTile icon={UserPlus} label={engagementSettings.partner_label || 'Become a Partner'} onClick={() => navigate('/order/become-partner')} color="text-yellow-600 bg-yellow-100" />}
              {engagementSettings?.donation_enabled && <IconTile icon={Heart} label={engagementSettings.donation_label || 'Donate'} onClick={() => navigate('/order/donate')} color="text-yellow-600 bg-yellow-100" />}
              {engagementSettings?.green_enabled && <IconTile icon={Leaf} label={engagementSettings.green_label || 'Green Account'} onClick={() => navigate('/order/green')} color="text-yellow-600 bg-yellow-100" />}
              {engagementSettings?.member_offers_enabled && <IconTile icon={Gamepad2} label={engagementSettings.member_offers_label || 'Member Offers'} onClick={() => navigate('/order/member-offers')} color="text-yellow-600 bg-yellow-100" />}
              <IconTile icon={Award} label="Daily Check-in" onClick={() => setTab('coupons')} color="text-yellow-600 bg-yellow-100" />
            </div>
          </CardContent>
        </Card>

        {/* Install app */}
        {available && canInstall && (
          <Card className="border-0 shadow-sm rounded-2xl bg-gradient-to-r from-yellow-100 to-orange-100">
            <CardContent className="p-4 flex items-center gap-3">
              <Smartphone className="h-8 w-8 text-orange-600" />
              <div className="flex-1">
                <p className="font-bold text-sm">Install the app</p>
                <p className="text-[11px] text-muted-foreground">Quick · Offline · Home Screen</p>
              </div>
              <Button size="sm" onClick={promptInstall} className="bg-orange-500 hover:bg-orange-600 rounded-full">
                <Download className="h-3.5 w-3.5 mr-1" /> Install
              </Button>
            </CardContent>
          </Card>
        )}

        {/* AI Smart Recommendations: Repeat → Time → Location */}
        <SmartRecommendations restaurants={restaurants as any} pastItems={pastItems as any} loc={null} />

        {/* Time-aware personalized feed (Breakfast/Lunch/Snacks/Dinner) */}
        <PersonalizedHomeFeed customerPhone={account?.phone} />

        {/* Collaborative filtering — "People like you also ordered" */}
        <YouMightLikeSection customerPhone={account?.phone} />

        {/* You might also like */}
        {recommended.length > 0 && (
          <div className="pt-2">
            <div className="text-center text-xs text-muted-foreground my-3 flex items-center gap-2">
              <span className="flex-1 h-px bg-border" />
              You might like
              <span className="flex-1 h-px bg-border" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              {recommended.map((r) => (
                <Link key={r.id} to={`/order/r/${r.slug}`}>
                  <Card className="border-0 shadow-sm rounded-2xl overflow-hidden active:scale-[0.98] transition">
                    <div className="aspect-[4/3] bg-muted relative">
                      {(r.online_cover_image || r.banner_url || r.logo_url) ? (
                        <SmartImage src={r.online_cover_image || r.banner_url || r.logo_url} alt={r.name} preset="card" className="w-full h-full object-cover" />
                      ) : <div className="w-full h-full flex items-center justify-center text-4xl">🍴</div>}
                      <span className="absolute bottom-1.5 left-1.5 text-[10px] font-bold text-white bg-black/60 backdrop-blur rounded px-1.5 py-0.5">
                        Free Delivery · 25 Minutes
                      </span>
                    </div>
                    <div className="p-2">
                      <p className="text-xs font-bold truncate">{r.name}</p>
                      <p className="text-[10px] text-orange-500 font-semibold mt-0.5">
                        <Star className="h-2.5 w-2.5 inline fill-orange-500" /> 4.7 · ৳{r.online_min_order_amount}+
                      </p>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>

      <AddressDialog open={addrOpen} onClose={() => setAddrOpen(false)} />
      <HelpFeedbackDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
      <MyDevicesDialog open={devicesOpen} onClose={() => setDevicesOpen(false)} />
      <CustomerSignupModal
        open={signupOpen}
        onClose={() => setSignupOpen(false)}
        onSuccess={() => setAccount(getCustomerAccount())}
      />
      <CustomerSettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}

/* -------------------- Address Manager (Supabase, synced with Profile) -------------------- */
