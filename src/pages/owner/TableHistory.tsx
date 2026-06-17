import { useMemo, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { History, Calendar, ReceiptText, Loader2, ChevronDown, ChevronUp, Download, CheckCircle2, Circle, FileDown, Search, X } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';

interface AddonRow {
  id: string;
  order_item_id: string;
  name: string;
  extra_price: number;
}
interface ItemRow {
  id: string;
  name: string;
  quantity: number;
  price: number;
  dispatched_at: string | null;
  order_item_addons: AddonRow[];
}
interface OrderRow {
  id: string;
  table_number: number;
  customer_name: string;
  customer_phone: string | null;
  status: string;
  total: number;
  created_at: string;
  payment_method: string;
  payment_status: string;
  order_items: ItemRow[];
}

const STATUS_KEY: Record<string, string> = {
  pending: 'ownerHistory.statusPending', confirmed: 'ownerHistory.statusConfirmed', preparing: 'ownerHistory.statusPreparing',
  ready: 'ownerHistory.statusReady', served: 'ownerHistory.statusServed', cancelled: 'ownerHistory.statusCancelled',
};

const QUICK_TABLES = [1, 2, 3, 4, 5];

const csvEscape = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const TableHistory = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const [tableFilter, setTableFilter] = useState<string>('all');
  const [days, setDays] = useState<string>('7');
  const [search, setSearch] = useState<string>('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const PAGE_SIZE = 50;
  const {
    data: pages,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['table-history', restaurant?.id, days],
    enabled: !!restaurant?.id,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const sinceIso = new Date(Date.now() - Number(days) * 86400000).toISOString();
      let q = supabase
        .from('orders')
        .select('id,table_number,customer_name,customer_phone,status,total,created_at,payment_method,payment_status,order_items(id,name,quantity,price,dispatched_at,order_item_addons(id,order_item_id,name,extra_price))')
        .eq('restaurant_id', restaurant!.id)
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);
      // Cursor: fetch rows older than the last seen created_at
      if (pageParam) q = q.lt('created_at', pageParam);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as OrderRow[];
    },
    getNextPageParam: (lastPage) => {
      if (!lastPage || lastPage.length < PAGE_SIZE) return undefined;
      return lastPage[lastPage.length - 1].created_at;
    },
    staleTime: 60_000,
  });

  const orders = useMemo<OrderRow[]>(
    () => (pages?.pages ?? []).flat(),
    [pages],
  );

  const tableNumbers = useMemo(() => {
    const set = new Set<number>();
    orders.forEach((o) => set.add(o.table_number));
    return Array.from(set).sort((a, b) => a - b);
  }, [orders]);

  const filtered = useMemo(() => {
    let list = orders;
    if (tableFilter !== 'all') {
      list = list.filter((o) => String(o.table_number) === tableFilter);
    }
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((o) =>
        o.order_items?.some(
          (it) =>
            it.name?.toLowerCase().includes(q) ||
            it.order_item_addons?.some((a) => a.name?.toLowerCase().includes(q)),
        ),
      );
    }
    return list;
  }, [orders, tableFilter, search]);

  const grouped = useMemo(() => {
    const map = new Map<number, OrderRow[]>();
    filtered.forEach((o) => {
      const arr = map.get(o.table_number) ?? [];
      arr.push(o);
      map.set(o.table_number, arr);
    });
    return Array.from(map.entries()).sort(([a], [b]) => a - b);
  }, [filtered]);

  const totals = useMemo(() => {
    let revenue = 0;
    let count = 0;
    filtered.forEach((o) => { revenue += Number(o.total); count++; });
    return { revenue, count };
  }, [filtered]);

  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    if (!restaurant?.id) return;
    setExporting(true);
    try {
      // Phase 3: CSV export bypasses the 500-row UI cap — fetches full data in batches
      const sinceIso = new Date(Date.now() - Number(days) * 86400000).toISOString();
      const PAGE = 500;
      const allRows: OrderRow[] = [];
      for (let from = 0; from < 50000; from += PAGE) {
        const { data, error } = await supabase
          .from('orders')
          .select('id,table_number,customer_name,customer_phone,status,total,created_at,payment_method,payment_status,order_items(id,name,quantity,price,dispatched_at,order_item_addons(id,order_item_id,name,extra_price))')
          .eq('restaurant_id', restaurant.id)
          .gte('created_at', sinceIso)
          .order('created_at', { ascending: false })
          .range(from, from + PAGE - 1);
        if (error) throw error;
        const batch = (data ?? []) as OrderRow[];
        allRows.push(...batch);
        if (batch.length < PAGE) break;
      }
      let exportRows = allRows;
      if (tableFilter !== 'all') exportRows = exportRows.filter((o) => String(o.table_number) === tableFilter);
      const q = search.trim().toLowerCase();
      if (q) {
        exportRows = exportRows.filter((o) =>
          o.order_items?.some(
            (it) => it.name?.toLowerCase().includes(q) || it.order_item_addons?.some((a) => a.name?.toLowerCase().includes(q)),
          ),
        );
      }
      if (exportRows.length === 0) {
        toast({ title: 'কোনো order নেই export করার মতো', variant: 'destructive' });
        return;
      }
      const headers = [
        'order_id', 'created_at', 'table_number', 'customer_name', 'customer_phone',
        'order_status', 'payment_method', 'payment_status', 'order_total',
        'item_name', 'item_quantity', 'item_unit_price', 'item_line_total',
        'item_dispatched_at', 'addons',
      ];
      const lines: string[] = [headers.join(',')];
      exportRows.forEach((o) => {
        if (!o.order_items || o.order_items.length === 0) {
          lines.push([
            o.id, o.created_at, o.table_number, o.customer_name, o.customer_phone ?? '',
            o.status, o.payment_method, o.payment_status, o.total,
            '', '', '', '', '', '',
          ].map(csvEscape).join(','));
          return;
        }
        o.order_items.forEach((it) => {
          const addonsStr = (it.order_item_addons ?? [])
            .map((a) => `${a.name}${Number(a.extra_price) > 0 ? ` (+${Number(a.extra_price).toFixed(0)})` : ''}`)
            .join(' | ');
          lines.push([
            o.id, o.created_at, o.table_number, o.customer_name, o.customer_phone ?? '',
            o.status, o.payment_method, o.payment_status, o.total,
            it.name, it.quantity, it.price, (Number(it.price) * Number(it.quantity)).toFixed(2),
            it.dispatched_at ?? '', addonsStr,
          ].map(csvEscape).join(','));
        });
      });
      const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const dateTag = new Date().toISOString().slice(0, 10);
      const tableTag = tableFilter === 'all' ? 'all-tables' : `table-${tableFilter}`;
      a.href = url;
      a.download = `${restaurant?.slug ?? 'orders'}-${tableTag}-${days}d-${dateTag}.csv`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: '✅ CSV downloaded', description: `${exportRows.length} order export হয়েছে (full data)` });
    } catch (e) {
      toast({ title: 'Export failed', description: (e as Error).message, variant: 'destructive' });
    } finally {
      setExporting(false);
    }
  };

  const downloadTemplate = () => {
    const headers = [
      'order_id', 'created_at', 'table_number', 'customer_name', 'customer_phone',
      'order_status', 'payment_method', 'payment_status', 'order_total',
      'item_name', 'item_quantity', 'item_unit_price', 'item_line_total',
      'item_dispatched_at', 'addons',
    ];
    const definitions = [
      '# COLUMN DEFINITIONS (delete this block before importing)',
      '# order_id: unique UUID of the order',
      '# created_at: ISO timestamp when order was placed',
      '# table_number: integer table number (e.g. 1, 2, 3)',
      '# customer_name: free-text customer name',
      '# customer_phone: phone number, may be empty',
      '# order_status: pending | confirmed | preparing | ready | served | cancelled',
      '# payment_method: cash | bkash | nagad | card | other',
      '# payment_status: pending | paid | failed | refunded',
      '# order_total: numeric total in BDT (taka)',
      '# item_name: name of the menu item in this row',
      '# item_quantity: integer quantity ordered',
      '# item_unit_price: per-unit price in BDT',
      '# item_line_total: item_unit_price × item_quantity',
      '# item_dispatched_at: ISO timestamp when item was dispatched (empty = not yet)',
      '# addons: pipe-separated list — e.g. "Extra Cheese (+30) | Spicy"',
    ];
    const sample = [
      'sample-uuid-0001', new Date().toISOString(), 5, 'Rahim Uddin', '01700000000',
      'served', 'cash', 'paid', 450,
      'Chicken Biryani', 2, 200, 400,
      new Date().toISOString(), 'Extra Raita (+20) | Less Spicy',
    ];
    const sample2 = [
      'sample-uuid-0002', new Date().toISOString(), 5, 'Rahim Uddin', '01700000000',
      'served', 'cash', 'paid', 450,
      'Coke 500ml', 1, 50, 50,
      '', '',
    ];
    const lines = [
      ...definitions,
      headers.join(','),
      sample.map(csvEscape).join(','),
      sample2.map(csvEscape).join(','),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `table-history-template.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast({ title: '📄 Template downloaded', description: 'Sample row + column definitions included' });
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <History className="w-6 h-6 text-primary" />
            টেবিল হিস্টরি
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            প্রতিটা টেবিলের অর্ডার দেখুন
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button onClick={downloadTemplate} variant="outline" className="gap-1.5">
            <FileDown className="w-4 h-4" /> Template
          </Button>
          <Button onClick={exportCsv} className="gap-1.5" disabled={exporting || (filtered.length === 0 && !exporting)}>
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} {exporting ? 'Exporting...' : 'Export CSV'}
          </Button>
        </div>
      </div>

      <Card className="p-2.5 bg-primary/5 border-primary/20 text-xs flex items-center justify-between gap-2">
        <span>মোট: {orders.length} টি অর্ডার</span>
        <span className="text-muted-foreground">{hasNextPage ? 'আরও আছে' : 'সব লোড হয়েছে'}</span>
      </Card>

      {/* Search box */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="আইটেম নাম দিয়ে সার্চ করুন"
          className="pl-9 pr-9"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-muted text-muted-foreground"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick table filter pills */}
      <Card className="p-3 space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider mr-1">Quick</span>
          <Button
            size="sm"
            variant={tableFilter === 'all' ? 'default' : 'outline'}
            className="h-7 text-xs"
            onClick={() => setTableFilter('all')}
          >
            🗂️ All tables
          </Button>
          {QUICK_TABLES.map((n) => (
            <Button
              key={n}
              size="sm"
              variant={tableFilter === String(n) ? 'default' : 'outline'}
              className="h-7 text-xs min-w-[44px]"
              onClick={() => setTableFilter(String(n))}
            >
              T{n}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end">
          <div>
            <label className="text-xs font-bold text-muted-foreground mb-1 block">টেবিল (সব)</label>
            <Select value={tableFilter} onValueChange={setTableFilter}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">সব টেবিল</SelectItem>
                {tableNumbers.map((n) => (
                  <SelectItem key={n} value={String(n)}>টেবিল {n}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs font-bold text-muted-foreground mb-1 block">গত কত দিন</label>
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">আজ</SelectItem>
                <SelectItem value="7">৭ দিন</SelectItem>
                <SelectItem value="30">৩০ দিন</SelectItem>
                <SelectItem value="90">৯০ দিন</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="text-right">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">মোট</p>
            <p className="font-extrabold text-lg leading-tight">৳{totals.revenue.toFixed(0)}</p>
            <p className="text-xs text-muted-foreground">{totals.count} order</p>
          </div>
        </div>
      </Card>

      {isLoading ? (
        <div className="text-center py-12"><Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" /></div>
      ) : grouped.length === 0 ? (
        <Card className="p-10 text-center text-muted-foreground">
          <ReceiptText className="w-10 h-10 mx-auto mb-2 opacity-30" />
          কোনো order পাওয়া যায়নি।
        </Card>
      ) : (
        <div className="space-y-3">
          {grouped.map(([tableNum, tableOrders]) => {
            const tableTotal = tableOrders.reduce((s, o) => s + Number(o.total), 0);
            return (
              <Card key={tableNum} className="overflow-hidden">
                <div className="bg-primary/5 px-4 py-2.5 flex items-center justify-between border-b">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">🍽️</span>
                    <p className="font-extrabold">টেবিল {tableNum}</p>
                    <span className="text-xs text-muted-foreground">({tableOrders.length} order)</span>
                  </div>
                  <p className="font-bold text-primary">৳{tableTotal.toFixed(0)}</p>
                </div>
                <div className="divide-y divide-border">
                  {tableOrders.map((o) => {
                    const isOpen = expanded[o.id] ?? false;
                    const dt = new Date(o.created_at);
                    const dispatchedCount = o.order_items.filter((it) => it.dispatched_at).length;
                    const totalCount = o.order_items.length;
                    const allDispatched = totalCount > 0 && dispatchedCount === totalCount;
                    return (
                      <div key={o.id} className="p-3">
                        <button
                          type="button"
                          onClick={() => setExpanded((p) => ({ ...p, [o.id]: !isOpen }))}
                          className="w-full flex items-center justify-between gap-2 text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-semibold">{o.customer_name}</span>
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground">
                                {STATUS_KEY[o.status] ? t(STATUS_KEY[o.status]) : o.status}
                              </span>
                              {totalCount > 0 && (
                                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1 ${
                                  allDispatched
                                    ? 'bg-emerald-500/15 text-emerald-700'
                                    : dispatchedCount > 0
                                    ? 'bg-amber-500/15 text-amber-700'
                                    : 'bg-muted text-muted-foreground'
                                }`}>
                                  {allDispatched ? <CheckCircle2 className="w-3 h-3" /> : <Circle className="w-3 h-3" />}
                                  Dispatched {dispatchedCount}/{totalCount}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5">
                              <Calendar className="w-3 h-3" />
                              {dt.toLocaleDateString('bn-BD')} · {dt.toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })}
                              {o.customer_phone && <span>· 📞 {o.customer_phone}</span>}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="font-bold text-sm">৳{Number(o.total).toFixed(0)}</span>
                            {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
                          </div>
                        </button>
                        {isOpen && (
                          <div className="mt-2 pl-2 border-l-2 border-primary/30 space-y-1.5">
                            {o.order_items.map((it) => {
                              const dispatched = !!it.dispatched_at;
                              return (
                                <div key={it.id} className={`text-xs ${dispatched ? 'opacity-70' : ''}`}>
                                  <div className="flex justify-between items-center gap-2">
                                    <span className="font-semibold flex items-center gap-1.5 flex-1">
                                      {dispatched
                                        ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                        : <Circle className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
                                      <span className={dispatched ? 'line-through text-muted-foreground' : ''}>{it.name}</span>
                                      <span className="text-muted-foreground">×{it.quantity}</span>
                                    </span>
                                    <span className="tabular-nums">৳{(it.price * it.quantity).toFixed(0)}</span>
                                  </div>
                                  {dispatched && (
                                    <p className="ml-5 text-[10px] text-emerald-700">
                                      Dispatched · {new Date(it.dispatched_at!).toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' })}
                                    </p>
                                  )}
                                  {it.order_item_addons?.length > 0 && (
                                    <ul className="ml-5 mt-0.5 space-y-0.5">
                                      {it.order_item_addons.map((a) => (
                                        <li key={a.id} className="flex justify-between text-[10.5px] text-muted-foreground">
                                          <span>+ {a.name}</span>
                                          {Number(a.extra_price) > 0 && <span>+৳{Number(a.extra_price).toFixed(0)}</span>}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              );
                            })}
                            <p className="text-[10px] text-muted-foreground pt-1 border-t border-border/40 mt-1">
                              💳 {o.payment_method} · {o.payment_status}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {hasNextPage && (
        <div className="flex justify-center pt-2">
          <Button
            variant="outline"
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage}
            className="gap-2"
          >
            {isFetchingNextPage ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> লোড হচ্ছে...</>
            ) : (
              <>আরো ৫০টা দেখান ↓</>
            )}
          </Button>
        </div>
      )}
    </div>
  );
};

export default TableHistory;
