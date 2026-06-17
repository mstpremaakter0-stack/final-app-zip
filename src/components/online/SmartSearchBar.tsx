import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import {
  Search, Star, Clock, MapPin, Filter, X, Mic, MicOff, TrendingUp, History, Flame,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger,
} from '@/components/ui/sheet';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  getRecentSearches, addRecentSearch, removeRecentSearch, clearRecentSearches,
} from '@/lib/recentSearches';
import { useVoiceSearch } from '@/hooks/useVoiceSearch';

type SortKey = 'relevance' | 'delivery' | 'rating' | 'price_asc' | 'price_desc' | 'distance';

interface Filters {
  maxDelivery?: number;
  minRating?: number;
  minPrice?: number;
  maxPrice?: number;
  maxDistance?: number;
  cuisines: string[];
  dietary: string[];
  ingredient: string;
  nearMe: boolean;
}

const EMPTY_FILTERS: Filters = {
  cuisines: [], dietary: [], ingredient: '', nearMe: false,
};

// Stable empty array — prevents useEffect from re-firing when query is disabled
const EMPTY_RESULTS: any[] = [];

const CUISINES = ['Italian', 'Chinese', 'Indian', 'Bangladeshi', 'Fast Food', 'BBQ', 'Dessert', 'Beverage', 'Snacks'];
const DIETARY = [
  { key: 'veg', label: 'Veg 🥬' },
  { key: 'non_veg', label: 'Non-Veg 🍗' },
  { key: 'halal', label: 'Halal ☪️' },
  { key: 'gluten_free', label: 'Gluten-Free 🌾' },
];

export default function SmartSearchBar({
  customerPhone,
  customerLat,
  customerLng,
  onItemClick,
  autoFocus,
  hideResults,
  onResultsChange,
}: {
  customerPhone?: string;
  customerLat?: number;
  customerLng?: number;
  onItemClick?: (item: any) => void;
  autoFocus?: boolean;
  hideResults?: boolean;
  onResultsChange?: (results: any[], query: string, isFetching: boolean) => void;
}) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sort, setSort] = useState<SortKey>('relevance');
  const [openFilter, setOpenFilter] = useState(false);
  const [focused, setFocused] = useState(false);
  const [recent, setRecent] = useState(getRecentSearches());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (autoFocus) inputRef.current?.focus(); }, [autoFocus]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 280);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (debounced.length >= 2 && customerPhone) {
      (supabase as any).rpc('track_customer_event', {
        _customer_phone: customerPhone,
        _event_type: 'search',
        _metadata: { query: debounced },
      });
    }
  }, [debounced, customerPhone]);

  const voice = useVoiceSearch((t) => { setQ(t); inputRef.current?.focus(); }, 'bn-BD');

  // Trending searches
  const { data: trendingQ = [] } = useQuery({
    queryKey: ['popular-searches'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('popular_searches', { _limit: 8 });
      if (error) return [];
      return (data || []) as Array<{ query: string; hits: number }>;
    },
  });

  // Effective sort: nearMe + has location → distance
  const effectiveSort: SortKey = filters.nearMe && customerLat ? 'distance' : sort;
  const effectiveMaxDist = filters.nearMe && !filters.maxDistance ? 10 : filters.maxDistance;

  const { data: results = EMPTY_RESULTS, isFetching } = useQuery({
    queryKey: ['smart-search', debounced, filters, effectiveSort, effectiveMaxDist, customerLat, customerLng],
    enabled: debounced.length >= 1,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('smart_search_menu', {
        _q: debounced,
        _max_delivery_minutes: filters.maxDelivery ?? null,
        _min_rating: filters.minRating ?? null,
        _min_price: filters.minPrice ?? null,
        _max_price: filters.maxPrice ?? null,
        _customer_lat: customerLat ?? null,
        _customer_lng: customerLng ?? null,
        _max_distance_km: effectiveMaxDist ?? null,
        _cuisines: filters.cuisines.length ? filters.cuisines : null,
        _dietary: filters.dietary.length ? filters.dietary : null,
        _ingredient: filters.ingredient || null,
        _sort: effectiveSort,
        _limit: 40,
      });
      if (error) throw error;
      return (data || []) as any[];
    },
  });

  // Use a ref to hold the latest callback so we don't re-run on every parent re-render.
  const onResultsChangeRef = useRef(onResultsChange);
  useEffect(() => { onResultsChangeRef.current = onResultsChange; });

  useEffect(() => {
    onResultsChangeRef.current?.(results as any[], debounced, isFetching);
  }, [results, debounced, isFetching]);

  // Autocomplete suggestions: distinct item names (first 6) from results
  const autocomplete = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ label: string; sublabel: string }> = [];
    for (const r of results as any[]) {
      const key = String(r.item_name || '').toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ label: r.item_name, sublabel: r.restaurant_name });
      if (out.length >= 6) break;
    }
    return out;
  }, [results]);

  const activeFilters =
    (filters.maxDelivery ? 1 : 0) +
    (filters.minRating ? 1 : 0) +
    (filters.minPrice ? 1 : 0) +
    (filters.maxPrice ? 1 : 0) +
    (filters.maxDistance ? 1 : 0) +
    (filters.cuisines.length ? 1 : 0) +
    (filters.dietary.length ? 1 : 0) +
    (filters.ingredient ? 1 : 0) +
    (filters.nearMe ? 1 : 0);

  function commitQuery(text: string) {
    if (!text.trim()) return;
    addRecentSearch(text.trim());
    setRecent(getRecentSearches());
  }

  function handleItemClick(r: any) {
    commitQuery(debounced || r.item_name);
    if (onItemClick) onItemClick(r);
    else if (r.slug) navigate(`/order/r/${r.slug}?item=${r.menu_item_id}`);
    setFocused(false);
  }

  function pickRecent(text: string) {
    setQ(text);
    inputRef.current?.focus();
  }

  function toggleArr(key: 'cuisines' | 'dietary', val: string) {
    setFilters((f) => {
      const has = f[key].includes(val);
      return { ...f, [key]: has ? f[key].filter((v) => v !== val) : [...f[key], val] };
    });
  }

  const showEmptyState = focused && debounced.length < 1;

  return (
    <div className="space-y-2 relative">
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
          <Input
            ref={inputRef}
            placeholder="খাবার, রেস্টুরেন্ট বা উপকরণ লিখুন..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 200)}
            onKeyDown={(e) => { if (e.key === 'Enter') commitQuery(q); }}
            className="pl-9 pr-20 rounded-full"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {q && (
              <button onClick={() => setQ('')} aria-label="Clear" className="p-1 text-zinc-400 hover:text-zinc-700">
                <X className="w-4 h-4" />
              </button>
            )}
            {voice.supported && (
              <button
                onClick={() => (voice.listening ? voice.stop() : voice.start())}
                aria-label="Voice search"
                className={`p-1.5 rounded-full transition ${voice.listening ? 'bg-[#D6246E] text-white animate-pulse' : 'text-zinc-500 hover:bg-zinc-100'}`}
              >
                {voice.listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}
          </div>
        </div>

        <Sheet open={openFilter} onOpenChange={setOpenFilter}>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" className="relative rounded-full">
              <Filter className="w-4 h-4" />
              {activeFilters > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#D6246E] text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                  {activeFilters}
                </span>
              )}
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="rounded-t-2xl max-h-[85vh] overflow-y-auto">
            <SheetHeader><SheetTitle>Advanced Filters</SheetTitle></SheetHeader>

            <div className="space-y-5 mt-4">
              <div>
                <Label className="text-xs font-semibold">Cuisine</Label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {CUISINES.map((c) => (
                    <button
                      key={c}
                      onClick={() => toggleArr('cuisines', c)}
                      className={`text-xs px-3 py-1.5 rounded-full border transition ${
                        filters.cuisines.includes(c)
                          ? 'bg-[#D6246E] text-white border-[#D6246E]'
                          : 'bg-white text-zinc-700 border-zinc-200'
                      }`}
                    >{c}</button>
                  ))}
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold">Dietary</Label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {DIETARY.map((d) => (
                    <button
                      key={d.key}
                      onClick={() => toggleArr('dietary', d.key)}
                      className={`text-xs px-3 py-1.5 rounded-full border transition ${
                        filters.dietary.includes(d.key)
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-zinc-700 border-zinc-200'
                      }`}
                    >{d.label}</button>
                  ))}
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold">Ingredient</Label>
                <Input
                  placeholder="যেমন: cheese, chicken, mango..."
                  value={filters.ingredient}
                  onChange={(e) => setFilters((f) => ({ ...f, ingredient: e.target.value }))}
                  className="mt-2"
                />
              </div>

              <div>
                <Label className="text-xs">Max Delivery: {filters.maxDelivery ?? 'Any'} min</Label>
                <Slider min={15} max={90} step={5} value={[filters.maxDelivery ?? 60]}
                  onValueChange={(v) => setFilters((f) => ({ ...f, maxDelivery: v[0] }))} />
              </div>

              <div>
                <Label className="text-xs">Min Rating: {filters.minRating ?? 'Any'} ⭐</Label>
                <Slider min={0} max={5} step={0.5} value={[filters.minRating ?? 0]}
                  onValueChange={(v) => setFilters((f) => ({ ...f, minRating: v[0] || undefined }))} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Min ৳</Label>
                  <Input type="number" value={filters.minPrice ?? ''} onChange={(e) => setFilters((f) => ({ ...f, minPrice: e.target.value ? +e.target.value : undefined }))} />
                </div>
                <div>
                  <Label className="text-xs">Max ৳</Label>
                  <Input type="number" value={filters.maxPrice ?? ''} onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value ? +e.target.value : undefined }))} />
                </div>
              </div>

              {customerLat && (
                <>
                  <div>
                    <Label className="text-xs">Max Distance: {filters.maxDistance ?? 'Any'} km</Label>
                    <Slider min={1} max={20} step={1} value={[filters.maxDistance ?? 5]}
                      onValueChange={(v) => setFilters((f) => ({ ...f, maxDistance: v[0] }))} />
                  </div>
                  <label className="flex items-center justify-between text-sm">
                    <span>📍 Near Me only (10 km)</span>
                    <input
                      type="checkbox"
                      checked={filters.nearMe}
                      onChange={(e) => setFilters((f) => ({ ...f, nearMe: e.target.checked }))}
                    />
                  </label>
                </>
              )}

              <div className="flex gap-2 sticky bottom-0 bg-white py-2">
                <Button variant="outline" className="flex-1" onClick={() => setFilters(EMPTY_FILTERS)}>Clear all</Button>
                <Button className="flex-1 bg-[#D6246E] hover:bg-[#b81f5e]" onClick={() => setOpenFilter(false)}>Apply</Button>
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Sort row + active filter chips */}
      {(debounced.length >= 1 || activeFilters > 0) && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            <SelectTrigger className="h-8 w-auto min-w-[140px] text-xs rounded-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="relevance">Relevance</SelectItem>
              <SelectItem value="delivery">Fastest delivery</SelectItem>
              <SelectItem value="rating">Top rated</SelectItem>
              <SelectItem value="price_asc">Price ↑</SelectItem>
              <SelectItem value="price_desc">Price ↓</SelectItem>
              {customerLat && <SelectItem value="distance">Nearest</SelectItem>}
            </SelectContent>
          </Select>
          {filters.cuisines.map((c) => (
            <Badge key={c} variant="secondary" className="cursor-pointer whitespace-nowrap" onClick={() => toggleArr('cuisines', c)}>
              {c} <X className="w-3 h-3 ml-1" />
            </Badge>
          ))}
          {filters.dietary.map((d) => (
            <Badge key={d} variant="secondary" className="cursor-pointer whitespace-nowrap" onClick={() => toggleArr('dietary', d)}>
              {d} <X className="w-3 h-3 ml-1" />
            </Badge>
          ))}
          {filters.ingredient && (
            <Badge variant="secondary" className="cursor-pointer whitespace-nowrap" onClick={() => setFilters((f) => ({ ...f, ingredient: '' }))}>
              {filters.ingredient} <X className="w-3 h-3 ml-1" />
            </Badge>
          )}
        </div>
      )}

      {/* Empty-state dropdown (recent + trending) */}
      {showEmptyState && (recent.length > 0 || trendingQ.length > 0) && (
        <div className="bg-white border border-zinc-100 rounded-2xl shadow-lg p-3 space-y-3">
          {recent.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-[11px] font-semibold text-zinc-500 flex items-center gap-1">
                  <History className="w-3 h-3" /> RECENT
                </p>
                <button className="text-[10px] text-zinc-400" onClick={() => { clearRecentSearches(); setRecent([]); }}>
                  Clear
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((r) => (
                  <button
                    key={r.q}
                    onMouseDown={(e) => { e.preventDefault(); pickRecent(r.q); }}
                    className="group inline-flex items-center gap-1 text-xs bg-zinc-50 hover:bg-zinc-100 border border-zinc-100 rounded-full px-2.5 py-1"
                  >
                    {r.q}
                    <X
                      className="w-3 h-3 text-zinc-400 hover:text-red-500"
                      onClick={(e) => { e.stopPropagation(); removeRecentSearch(r.q); setRecent(getRecentSearches()); }}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
          {trendingQ.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold text-zinc-500 mb-1.5 flex items-center gap-1">
                <TrendingUp className="w-3 h-3" /> TRENDING
              </p>
              <div className="flex flex-wrap gap-1.5">
                {trendingQ.map((t) => (
                  <button
                    key={t.query}
                    onMouseDown={(e) => { e.preventDefault(); pickRecent(t.query); }}
                    className="text-xs bg-[#FFF1F6] hover:bg-[#ffe1ec] text-[#D6246E] rounded-full px-2.5 py-1 flex items-center gap-1"
                  >
                    <Flame className="w-3 h-3" /> {t.query}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Autocomplete chips */}
      {!hideResults && debounced && autocomplete.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {autocomplete.map((s) => (
            <button
              key={s.label}
              onMouseDown={(e) => { e.preventDefault(); pickRecent(s.label); }}
              className="text-xs bg-white border border-zinc-200 hover:border-[#D6246E] rounded-full px-2.5 py-1"
            >
              {s.label} <span className="text-zinc-400">· {s.sublabel}</span>
            </button>
          ))}
        </div>
      )}

      {/* Results list */}
      {!hideResults && debounced && (
        <div className="space-y-1.5 max-h-[60vh] overflow-y-auto">
          {isFetching && <p className="text-xs text-zinc-500 text-center py-3">searching...</p>}
          {!isFetching && results.length === 0 && (
            <p className="text-xs text-zinc-500 text-center py-6">কিছু পাওয়া যায়নি — বানান চেক করুন বা ফিল্টার কমান</p>
          )}
          {results.map((r: any) => (
            <button
              key={r.menu_item_id}
              onClick={() => handleItemClick(r)}
              className="w-full flex items-center gap-3 p-2.5 bg-white border border-zinc-100 hover:border-[#D6246E] rounded-xl text-left transition"
            >
              {r.image ? (
                <img src={r.image} alt={r.item_name} className="w-12 h-12 rounded-lg object-cover" loading="lazy" />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-zinc-100" />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="font-semibold text-sm truncate">{r.item_name}</p>
                  {r.is_open === false && <span className="text-[9px] bg-zinc-200 text-zinc-600 px-1.5 rounded">Closed</span>}
                </div>
                <p className="text-[11px] text-zinc-500 truncate">{r.restaurant_name} · {r.match_reason}</p>
                <div className="flex items-center gap-2 text-[10px] text-zinc-500 mt-0.5">
                  {Number(r.rating) > 0 && (
                    <span className="flex items-center gap-0.5"><Star className="w-2.5 h-2.5 fill-yellow-500 text-yellow-500" />{Number(r.rating).toFixed(1)}</span>
                  )}
                  {Number(r.avg_delivery_minutes) > 0 && (
                    <span className="flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" />{r.avg_delivery_minutes}m</span>
                  )}
                  {r.distance_km != null && (
                    <span className="flex items-center gap-0.5"><MapPin className="w-2.5 h-2.5" />{r.distance_km}km</span>
                  )}
                  {Array.isArray(r.dietary_tags) && r.dietary_tags.slice(0, 2).map((t: string) => (
                    <span key={t} className="bg-emerald-50 text-emerald-700 px-1.5 rounded">{t}</span>
                  ))}
                </div>
              </div>
              <p className="font-bold text-sm text-[#D6246E]">৳{r.price}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
