import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Users, Search, Phone, Download, AlertTriangle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { SkeletonList } from '@/components/admin/AdminSkeleton';

type Restaurant = { id: string; name: string; slug: string };
type CustomerRow = {
  phone: string;
  customer_name: string | null;
  sources: string[];
  total_orders: number;
  total_spent: number;
  last_seen: string;
  first_seen: string;
};

const SOURCE_COLORS: Record<string, string> = {
  order: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  pos: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  spin: 'bg-pink-500/15 text-pink-700 dark:text-pink-300',
  reservation: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
  membership: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  birthday: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  loyalty: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  profile: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
};

const formatPhone = (digits: string) => {
  // Show full number — admin only page
  if (digits.startsWith('880')) return `+${digits}`;
  return digits;
};

type QuickFilter = 'all' | 'has_orders' | 'no_orders' | 'repeat' | 'loyalty' | 'spin_only';

const CUST_PAGE = 100;

const AdminCustomers = () => {
  const [restaurantId, setRestaurantId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [visibleCust, setVisibleCust] = useState(CUST_PAGE);

  const { data: restaurants = [] } = useQuery({
    queryKey: ['admin-customers-restaurants'],
    queryFn: async () => {
      const { data } = await supabase
        .from('restaurants')
        .select('id, name, slug')
        .order('name');
      return (data || []) as Restaurant[];
    },
  });

  const { data: customers = [], isLoading, error: queryError } = useQuery({
    queryKey: ['admin-customers', restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await (supabase.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>,
      ) => Promise<{ data: CustomerRow[] | null; error: { message: string } | null }>)(
        'admin_list_restaurant_customers',
        { _restaurant_id: restaurantId },
      );
      if (error) throw new Error(error.message);
      return (data || []) as CustomerRow[];
    },
  });

  useEffect(() => {
    if (queryError) {
      toast({
        title: 'Failed to load customers',
        description: (queryError as Error).message,
        variant: 'destructive',
      });
    }
  }, [queryError]);

  useEffect(() => { setVisibleCust(CUST_PAGE); }, [restaurantId, quickFilter, search]);

  const filtered = useMemo(() => {
    let list = customers;
    // Quick filter buckets
    switch (quickFilter) {
      case 'has_orders':
        list = list.filter((c) => c.total_orders > 0);
        break;
      case 'no_orders':
        list = list.filter((c) => c.total_orders === 0);
        break;
      case 'repeat':
        list = list.filter((c) => c.total_orders >= 2);
        break;
      case 'loyalty':
        list = list.filter((c) => c.sources.includes('loyalty'));
        break;
      case 'spin_only':
        list = list.filter((c) => c.sources.includes('spin') && c.total_orders === 0);
        break;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (c) =>
          c.phone.includes(q) ||
          (c.customer_name || '').toLowerCase().includes(q) ||
          c.sources.some((s) => s.includes(q)),
      );
    }
    return list;
  }, [customers, search, quickFilter]);

  const counts = useMemo(() => ({
    all: customers.length,
    has_orders: customers.filter((c) => c.total_orders > 0).length,
    no_orders: customers.filter((c) => c.total_orders === 0).length,
    repeat: customers.filter((c) => c.total_orders >= 2).length,
    loyalty: customers.filter((c) => c.sources.includes('loyalty')).length,
    spin_only: customers.filter((c) => c.sources.includes('spin') && c.total_orders === 0).length,
  }), [customers]);

  const exportCSV = () => {
    const rows = [
      ['Phone', 'Name', 'Sources', 'Orders', 'Total Spent (৳)', 'First Seen', 'Last Seen'],
      ...filtered.map((c) => [
        formatPhone(c.phone),
        c.customer_name || '',
        c.sources.join('|'),
        String(c.total_orders),
        String(c.total_spent),
        c.first_seen,
        c.last_seen,
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const restName = restaurants.find((r) => r.id === restaurantId)?.slug || 'restaurant';
    a.href = url;
    a.download = `customers-${restName}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl">
      <div className="flex items-center gap-2 mb-4">
        <Users className="w-6 h-6 text-primary" />
        <h2 className="text-2xl font-extrabold">Customer Phone Directory</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        Restaurant-wise unified list — collected from Orders, POS, Spins, Reservations, Memberships, Birthday Club, Loyalty, and Profile sign-ups. Restaurant owners cannot view these numbers.
      </p>

      <Card className="p-4 mb-4">
        <label className="text-xs font-bold text-muted-foreground mb-1 block">Select Restaurant</label>
        <select
          value={restaurantId}
          onChange={(e) => setRestaurantId(e.target.value)}
          className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-medium"
        >
          <option value="">— Choose a restaurant —</option>
          {restaurants.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} ({r.slug})
            </option>
          ))}
        </select>
      </Card>

      {restaurantId && (
        <>
          <div className="flex flex-col md:flex-row gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search phone, name, or source…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <button
              onClick={exportCSV}
              disabled={filtered.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-bold disabled:opacity-50"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </div>

          {/* Quick filter chips */}
          <div className="flex flex-wrap gap-2 mb-3">
            {([
              { id: 'all', label: 'All' },
              { id: 'has_orders', label: 'Has orders' },
              { id: 'repeat', label: 'Repeat (2+)' },
              { id: 'no_orders', label: 'No orders' },
              { id: 'loyalty', label: 'Loyalty' },
              { id: 'spin_only', label: 'Spin only' },
            ] as { id: QuickFilter; label: string }[]).map((f) => {
              const active = quickFilter === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setQuickFilter(f.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-background text-foreground border-border hover:bg-muted',
                  )}
                >
                  {f.label}
                  <span className={cn(
                    'inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full text-[10px] font-bold',
                    active ? 'bg-primary-foreground/20' : 'bg-muted',
                  )}>
                    {counts[f.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="text-sm text-muted-foreground mb-2">
            Showing: <span className="font-bold text-foreground">{Math.min(visibleCust, filtered.length)}</span> of {filtered.length} customer{filtered.length === 1 ? '' : 's'}
            {filtered.length < customers.length && <span className="ml-1">(filtered from {customers.length} total)</span>}
          </div>

          {isLoading ? (
            <SkeletonList rows={5} />
          ) : queryError ? (
            <Card className="p-6 text-center text-sm border-destructive/40 bg-destructive/5">
              <AlertTriangle className="w-5 h-5 mx-auto mb-2 text-destructive" />
              <p className="font-bold text-destructive">Failed to load customers</p>
              <p className="text-xs text-muted-foreground mt-1">{(queryError as Error).message}</p>
            </Card>
          ) : filtered.length === 0 ? (
            <AdminEmptyState
              icon={Users}
              title="কোনো Customer নেই"
              description="এই restaurant এ এখনো কোনো order হয়নি। Customer order করলে এখানে দেখা যাবে।"
              colorClass="text-purple-600"
              bgClass="bg-purple-500/10"
            />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase">
                  <tr>
                    <th className="text-left px-3 py-2">Phone</th>
                    <th className="text-left px-3 py-2">Name</th>
                    <th className="text-left px-3 py-2">Sources</th>
                    <th className="text-right px-3 py-2">Orders</th>
                    <th className="text-right px-3 py-2">Spent</th>
                    <th className="text-left px-3 py-2 hidden md:table-cell">Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, visibleCust).map((c) => (
                    <tr key={c.phone} className="border-t border-border hover:bg-muted/30">
                      <td className="px-3 py-2 font-mono font-semibold">
                        <a
                          href={`tel:${c.phone}`}
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          <Phone className="w-3 h-3" /> {formatPhone(c.phone)}
                        </a>
                      </td>
                      <td className="px-3 py-2">{c.customer_name || <span className="text-muted-foreground">—</span>}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {c.sources.map((s) => (
                            <Badge key={s} variant="secondary" className={`text-[10px] ${SOURCE_COLORS[s] || ''}`}>
                              {s}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">{c.total_orders}</td>
                      <td className="px-3 py-2 text-right font-semibold">৳{Number(c.total_spent).toFixed(0)}</td>
                      <td className="px-3 py-2 hidden md:table-cell text-xs text-muted-foreground">
                        {new Date(c.last_seen).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          {filtered.length > visibleCust && (
            <div className="flex justify-center mt-3">
              <button
                onClick={() => setVisibleCust((v) => v + CUST_PAGE)}
                className="px-5 py-2 rounded-lg border border-border bg-background text-sm font-bold hover:bg-muted transition"
              >
                আরো দেখুন ({filtered.length - visibleCust} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AdminCustomers;
