import { useEffect, useMemo, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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

export default function OrdersTab() {
  const { user } = useAuth();
  // useMyOnlineOrders now handles both logged-in and guest users:
  // it fetches by user_id + customer_phone + localStorage codes.
  const { data: serverOrders = [], isLoading: ordersLoading } = useMyOnlineOrders();
  const codes = useMemo(
    () => serverOrders.map((o: any) => o.order_code).filter(Boolean) as string[],
    [serverOrders],
  );

  const { data: statuses = {}, refetch } = useOrderStatuses(codes);

  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');
  const [search, setSearch] = useState('');

  // useOrderStatuses already polls every 20s — no realtime channel needed


  // Fetch restaurant names/logos for the listed orders
  const restIds = useMemo(() => {
    const ids = new Set<string>();
    codes.forEach((c) => {
      const o = (statuses as any)[c];
      if (o?.restaurant_id) ids.add(o.restaurant_id);
    });
    return Array.from(ids);
  }, [codes, statuses]);

  const { data: restMap = {} } = useQuery({
    queryKey: ['orders-tab-rests', restIds.join(',')],
    enabled: restIds.length > 0,
    staleTime: 5 * 60_000, gcTime: 10 * 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from('restaurants')
        .select('id,name,logo_url,online_cover_image')
        .in('id', restIds);
      const map: Record<string, any> = {};
      (data || []).forEach((r: any) => { map[r.id] = r; });
      return map;
    },
  });

  const qc = useQueryClient();
  const remove = useCallback((code: string) => {
    removeRecentOrderCode(code);
    // Invalidate so useMyOnlineOrders re-fetches without the removed code
    qc.invalidateQueries({ queryKey: ['my-online-orders'] });
  }, [qc]);


  const filteredCodes = codes.filter((code) => {
    const o = (statuses as any)[code];
    if (filter === 'active' && o?.status && ['delivered', 'cancelled'].includes(o.status)) return false;
    if (filter === 'done' && o?.status && !['delivered', 'cancelled'].includes(o.status)) return false;
    if (search && !code.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const FILTERS: { key: typeof filter; label: string }[] = [
    { key: 'all', label: 'All Orders' },
    { key: 'active', label: 'Ongoing' },
    { key: 'done', label: 'Complete' },
  ];

  return (
    <div className="pb-6 min-h-screen bg-muted/30">
      {/* Yellow rounded header */}
      <div className="bg-gradient-to-b from-yellow-300 to-yellow-200 px-4 pt-5 pb-8 rounded-b-3xl relative">
        <div className="flex items-center justify-between">
          <div className="w-10" />
          <h1 className="text-xl font-extrabold text-gray-900">Order</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSearch(search ? '' : ' ')}
              className="w-10 h-10 rounded-full bg-white/70 backdrop-blur flex items-center justify-center active:scale-95"
              aria-label="Search"
            >
              <Search className="h-4 w-4 text-gray-800" />
            </button>
            <Link
              to="/order/track"
              className="relative w-10 h-10 rounded-full bg-white/70 backdrop-blur flex items-center justify-center active:scale-95"
              aria-label="Help"
            >
              <ClipboardList className="h-4 w-4 text-gray-800" />
              {codes.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-yellow-200">
                  {codes.length > 99 ? '99+' : codes.length}
                </span>
              )}
            </Link>
          </div>
        </div>

        {search !== '' && (
          <div className="mt-3 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search.trim()}
              onChange={(e) => setSearch(e.target.value || ' ')}
              placeholder="Find order code"
              className="pl-9 h-10 rounded-full bg-white border-0 shadow-sm"
              autoFocus
            />
          </div>
        )}

        {/* Filter pills */}
        <div className="flex items-center gap-2 mt-4 overflow-x-auto no-scrollbar">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`shrink-0 px-5 h-9 rounded-full text-sm font-semibold transition ${
                  active
                    ? 'bg-gray-900 text-white shadow'
                    : 'bg-white/80 text-gray-700 border border-white'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-4 -mt-4 space-y-3 relative">
        {filteredCodes.length === 0 ? (
          <Card className="border-0 shadow-sm rounded-2xl">
            <CardContent className="p-10 text-center text-sm text-muted-foreground">
              <ClipboardList className="h-10 w-10 mx-auto mb-2 opacity-40" />
              <p className="font-semibold text-foreground">No orders yet</p>
              <p className="text-xs mt-1">Place your first order, it'll show here</p>
            </CardContent>
          </Card>
        ) : (
          filteredCodes.map((code) => {
            const o = (statuses as any)[code];
            const s = o?.status ? STATUS_LABEL[o.status] : { text: 'Loading', cls: 'bg-gray-100 text-gray-600' };
            const rest = o?.restaurant_id ? (restMap as any)[o.restaurant_id] : null;
            const items: any[] = Array.isArray(o?.items) ? o.items : [];
            const totalQty = items.reduce((a, it) => a + Number(it.qty || it.quantity || 1), 0);
            const firstItem = items[0];
            const isDone = o?.status && ['delivered', 'cancelled'].includes(o.status);

            return (
              <Card key={code} className="border-0 shadow-sm rounded-2xl overflow-hidden">
                <CardContent className="p-0">
                  {/* Restaurant header row */}
                  <Link to={`/order/track/${code}`} className="flex items-center gap-3 px-4 pt-4">
                    <div className="w-10 h-10 rounded-xl overflow-hidden bg-gradient-to-br from-pink-100 to-yellow-100 shrink-0 flex items-center justify-center">
                      {rest?.logo_url || rest?.online_cover_image ? (
                        <SmartImage src={rest.logo_url || rest.online_cover_image} alt={rest.name} preset="card" className="w-full h-full object-cover" />
                      ) : <span className="text-lg">🍽️</span>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-900 truncate">{rest?.name || `#${code}`}</p>
                      <p className="text-[11px] text-muted-foreground">#{code}</p>
                    </div>
                    <span className={`text-[11px] font-bold px-2 py-1 rounded-full ${s.cls}`}>{s.text}</span>
                  </Link>

                  {/* Item row */}
                  {firstItem && (
                    <Link to={`/order/track/${code}`} className="flex items-center gap-3 px-4 pt-3">
                      <div className="w-16 h-16 rounded-xl overflow-hidden bg-muted shrink-0 flex items-center justify-center">
                        {firstItem.image ? (
                          <SmartImage src={firstItem.image} alt={firstItem.name} preset="card" className="w-full h-full object-cover" />
                        ) : <span className="text-2xl">🍔</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-900 line-clamp-2">
                          {items.map((it) => `${it.name || it.name_bn || 'Item'} × ${it.qty || it.quantity || 1}`).join(' + ')}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-base font-extrabold text-gray-900">৳{o?.total ?? '—'}</p>
                        <p className="text-[11px] text-muted-foreground">Total {totalQty} Tee</p>
                      </div>
                    </Link>
                  )}

                  {/* Footer action row */}
                  <div className="flex items-center justify-between gap-2 px-4 py-3 mt-3 border-t border-border/40">
                    <button
                      onClick={(e) => { e.preventDefault(); remove(code); }}
                      className="text-[11px] text-muted-foreground hover:text-red-500 inline-flex items-center gap-1"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                    <Link
                      to={isDone ? `/order/r/${rest?.slug || ''}` : `/order/track/${code}`}
                      className="px-4 h-9 rounded-full border border-gray-300 text-xs font-semibold text-gray-800 hover:bg-gray-50 inline-flex items-center"
                    >
                      {isDone ? 'Order again' : 'Track Order'}
                    </Link>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}

        <div className="text-center pt-3">
          <Button variant="outline" asChild size="sm" className="rounded-full">
            <Link to="/order/track">Track with code</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/* -------------------- ME TAB -------------------- */
