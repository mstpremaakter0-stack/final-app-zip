import { useCallback, useEffect, useMemo, useState } from 'react';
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

export default function HomeTab({
  loc, locLabel, search, setSearch, list, isLoading, category, setCategory, onLocationClick, foodItems, customerPhone, customerLat, customerLng,
}: any) {
  const navigate = useNavigate();
  const showFoodView = !!(search.trim() || (category && category !== 'all'));
  const foods = useInfiniteList<any>(foodItems, { pageSize: 24 });
  const restos = useInfiniteList<any>(list, { pageSize: 12 });
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);

  const handleSearchItemClick = useCallback((r: any) => {
    try {
      const cart = useCustomerCart.getState();
      cart.setContext(r.restaurant_id, r.slug, 0);
      cart.setOrderType('takeaway');
      cart.addItem({
        id: r.menu_item_id,
        name: r.item_name,
        price: Number(r.price) || 0,
        image: r.image || null,
        category: '',
        description: null,
        is_hot_deal: false,
      }, [], undefined);
      navigate('/order/checkout');
    } catch (e) {
      console.error(e);
      toast.error('Cart Could not add to');
    }
  }, [navigate]);

  const handleResultsChange = useCallback((results: any[], q: string, loading: boolean) => {
    setSearchResults(results);
    setSearchQuery(q);
    setSearchLoading(loading);
  }, []);

  return (
    <>
      <div className="bg-gradient-to-b from-yellow-300 to-yellow-200 px-4 pt-4 pb-6 rounded-b-3xl">
        <div className="flex items-start justify-between mb-3 gap-2">
          <h1 className="text-2xl font-extrabold text-gray-900 shrink-0">Home <span className="text-gray-500 font-normal text-base">| Delivery</span></h1>
          <button onClick={onLocationClick} className="flex items-start gap-1 text-xs bg-white/70 rounded-2xl px-2.5 py-1.5 max-w-[60%] text-left active:scale-95">
            <MapPin className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
            <span className="leading-snug break-words">{loc ? (locLabel || 'Loading location…') : 'Set location'}</span>
          </button>
        </div>

        <SmartSearchBar
          customerPhone={customerPhone}
          customerLat={customerLat}
          customerLng={customerLng}
          hideResults
          onItemClick={handleSearchItemClick}
          onResultsChange={handleResultsChange}
        />

      </div>




      {/* Categories with active state */}
      <div className="px-4 mt-4">
        <div className="bg-white rounded-2xl p-3 shadow-sm grid grid-cols-5 gap-y-4">
          {CATEGORIES.map((c) => {
            const active = category === c.key;
            return (
              <button
                key={c.key}
                onClick={() => setCategory(c.key)}
                className="flex flex-col items-center gap-1 active:scale-95 transition"
              >
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${c.color} ${active ? 'ring-2 ring-yellow-500 ring-offset-1' : ''}`}>
                  <c.icon className="h-6 w-6" />
                </div>
                <span className={`text-[11px] ${active ? 'text-yellow-700 font-bold' : 'text-gray-700'}`}>{c.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Search results — shown below categories */}
      {searchQuery && (
        <div className="px-4 mt-4">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-bold text-sm">"{searchQuery}" For results</h2>
            <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full">{searchResults.length} found</span>
          </div>
          {searchLoading && searchResults.length === 0 ? (
            <p className="text-xs text-zinc-500 text-center py-4">searching...</p>
          ) : searchResults.length === 0 ? (
            <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">
              Nothing found — Check spelling or reduce filters
            </CardContent></Card>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {searchResults.map((r: any) => (
                <button
                  key={r.menu_item_id}
                  onClick={() => handleSearchItemClick(r)}
                  className="text-left"
                >
                  <Card className="overflow-hidden border-0 shadow-sm active:scale-[0.98] transition h-full">
                    <div className="w-full aspect-square bg-muted overflow-hidden">
                      {r.image ? (
                        <SmartImage src={r.image} alt={r.item_name} preset="card" className="w-full h-full object-cover" />
                      ) : <div className="w-full h-full flex items-center justify-center text-4xl">🍽️</div>}
                    </div>
                    <CardContent className="p-2">
                      <h3 className="font-semibold text-xs truncate">{r.item_name}</h3>
                      <p className="text-[10px] text-muted-foreground truncate">{r.restaurant_name}</p>
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-sm font-bold text-[#D6246E]">৳{r.price}</span>
                        {r.distance_km != null && <span className="text-[10px] text-muted-foreground">{Number(r.distance_km).toFixed(1)}km</span>}
                      </div>
                    </CardContent>
                  </Card>
                </button>
              ))}
            </div>
          )}
        </div>
      )}



      {showFoodView ? (
        <div className="px-4 mt-4">
          {/* 100% rule-based suggestions (location / weather / repeat / trending) */}
          <CategoryRecommendations category={category} foodItems={foodItems} loc={loc} />

          <div className="flex items-center justify-between mb-2 mt-2">
            <h2 className="font-bold">
              {search.trim() ? `"${search}" For Food` : `${CATEGORIES.find((c:any)=>c.key===category)?.label || ''} items`}
            </h2>
            <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full">{foodItems.length} found</span>
          </div>
          {foodItems.length === 0 ? (
            <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">
              <Utensils className="h-8 w-8 mx-auto mb-2 opacity-50" />
              No food found. Try another category.
            </CardContent></Card>
          ) : (
            <div className="grid grid-cols-2 gap-3 pb-4">
              {foods.visible.map((it: any) => {
                const img = it.online_image || it.image;
                const price = it.online_price ?? it.price;
                const rest = it.restaurants;
                return (
                  <Link key={it.id} to={`/order/r/${rest?.slug}`}>
                    <Card className="overflow-hidden border-0 shadow-sm active:scale-[0.98] transition h-full">
                      <div className="w-full aspect-square bg-muted overflow-hidden">
                        {img ? (
                          <SmartImage src={img} alt={it.name} preset="card" className="w-full h-full object-cover" />
                        ) : <div className="w-full h-full flex items-center justify-center text-4xl">🍽️</div>}
                      </div>
                      <CardContent className="p-2">
                        <h3 className="font-semibold text-xs truncate">{it.name_bn || it.name}</h3>
                        <p className="text-[10px] text-muted-foreground truncate">{rest?.name}</p>
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-sm font-bold text-red-500">৳{price}</span>
                          {it._dist != null && <span className="text-[10px] text-muted-foreground">{it._dist.toFixed(1)}km</span>}
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
              {foods.hasMore && (
                <div ref={foods.sentinelRef} className="col-span-2 py-4 text-center text-xs text-muted-foreground">
                  Loading more…
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {list.length > 0 && (
            <div className="px-4 mt-4">
              <Card className="border-0 shadow-sm">
                <CardContent className="p-3">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-bold text-sm">⭐ Featured Picks <span className="ml-2 text-[10px] bg-red-500 text-white px-1.5 py-0.5 rounded">Free delivery</span></h3>
                    <button onClick={() => document.getElementById('nearby-list')?.scrollIntoView({ behavior: 'smooth' })} className="text-xs text-muted-foreground">More ›</button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {list.slice(0, 2).map((r: any) => (
                      <Link key={r.id} to={`/order/r/${r.slug}`} className="flex gap-2 items-center">
                        <div className="w-14 h-14 rounded-lg bg-muted overflow-hidden shrink-0">
                          {r.logo_url || r.online_cover_image ? (
                            <SmartImage src={r.logo_url || r.online_cover_image} alt={r.name} preset="card" className="w-full h-full object-cover" />
                          ) : <div className="w-full h-full flex items-center justify-center text-2xl">🍔</div>}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{r.name}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{r.tagline || 'Best seller'}</p>
                          <p className="text-xs font-bold text-red-500">৳{r.online_min_order_amount}+</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          <div id="nearby-list" className="px-4 mt-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-bold">Nearby Restaurants</h2>
              <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded-full">{list.length} found</span>
            </div>

            {isLoading ? (
              <p className="text-center text-muted-foreground py-8 text-sm">Loading...</p>
            ) : list.length === 0 ? (
              <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">
                <Utensils className="h-8 w-8 mx-auto mb-2 opacity-50" />
                No restaurants matched. Try a different category.
              </CardContent></Card>
            ) : (
              <div className="space-y-3 pb-4">
                {restos.visible.map((r: any) => (
                  <Link key={r.id} to={`/order/r/${r.slug}`}>
                    <Card className="overflow-hidden border-0 shadow-sm active:scale-[0.98] transition">
                      <CardContent className="p-3 flex gap-3">
                        <div className="w-24 h-24 rounded-xl bg-muted overflow-hidden shrink-0 relative">
                          {(r.online_cover_image || r.banner_url || r.logo_url) ? (
                            <SmartImage src={r.online_cover_image || r.banner_url || r.logo_url} alt={r.name} preset="card" className="w-full h-full object-cover" />
                          ) : <div className="w-full h-full flex items-center justify-center text-3xl">🍴</div>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-sm truncate">{r.name}</h3>
                          <div className="flex items-center gap-2 text-[11px] text-muted-foreground mt-0.5">
                            <span className="flex items-center gap-0.5 text-orange-500 font-semibold">
                              <Star className="h-3 w-3 fill-orange-500" /> 4.7
                            </span>
                            <span>·</span>
                            <span>৳{r.online_min_order_amount} min</span>
                            {r._dist !== null && (<><span>·</span><span>{r._dist.toFixed(1)}km</span></>)}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-1 truncate">
                            Delivery ৳{r.online_delivery_fee_per_km}/km · ~25 min
                          </p>
                          {r.tagline && (
                            <p className="text-[11px] mt-1 text-red-500 truncate">"{r.tagline}"</p>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
                {restos.hasMore && (
                  <div ref={restos.sentinelRef} className="py-4 text-center text-xs text-muted-foreground">
                    Loading more restaurants…
                  </div>
                )}
              </div>

            )}
          </div>

          {/* Discovery: trending / new / offers / recommended */}
          <div className="mt-6">
            <DiscoveryFeed customerLat={loc?.lat} customerLng={loc?.lng} />
          </div>
        </>
      )}
    </>
  );
}
