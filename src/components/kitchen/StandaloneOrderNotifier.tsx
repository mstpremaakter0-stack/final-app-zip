import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, X, Utensils, ShoppingBag, Receipt, Calendar } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { StaffSession } from '@/lib/staffSession';
import { StaffDashboardData, StaffOrder } from '@/hooks/useStaffDashboard';

/**
 * Visual popup notifier for kitchen-standalone chef.
 * Reads the SAME cached `staff-dashboard` query that useStaffDashboard owns
 * (React Query dedups by key, and we set enabled:false so we don't double-fetch
 * or open duplicate realtime subscriptions).
 */

type Notice = {
  id: string;
  table_number: number;
  customer_name: string;
  total: number;
  order_type?: string;
  source?: string;
};

interface Props {
  session: StaffSession;
}

export const StandaloneOrderNotifier = ({ session }: Props) => {
  const seen = useRef<Set<string>>(new Set());
  const initialized = useRef(false);
  const [notices, setNotices] = useState<Notice[]>([]);

  // Subscribe to the existing query cache entry without triggering a new fetch.
  const { data } = useQuery<StaffDashboardData>({
    queryKey: ['staff-dashboard', session.staff_id],
    enabled: false,
  });

  useEffect(() => {
    seen.current = new Set();
    initialized.current = false;
    setNotices([]);
  }, [session.staff_id, session.restaurant_id]);

  useEffect(() => {
    if (!data) return;
    const orders: StaffOrder[] = data.orders || [];

    if (!initialized.current) {
      orders.forEach((o) => seen.current.add(o.id));
      initialized.current = true;
      return;
    }

    // Only alert on cookable orders (pending requires manager confirm first)
    const cookable = orders.filter((o) => o.status === 'confirmed' || o.status === 'preparing');

    cookable.forEach((o) => {
      if (seen.current.has(o.id)) return;
      seen.current.add(o.id);

      const isPOS = o.source === 'pos';
      const isBooking = o.source === 'booking' || o.source === 'reservation';
      const isDineIn = !o.order_type || o.order_type === 'dine_in';
      const tableLabel = isPOS
        ? '🧾 POS Counter'
        : isBooking
          ? '📅 Booking'
          : isDineIn
            ? `🍽️ টেবিল ${o.table_number}`
            : o.order_type === 'pre_order_takeaway'
              ? '🥡 টেকঅ্যাওয়ে'
              : '⏰ প্রি-অর্ডার';

      const notice: Notice = {
        id: o.id,
        table_number: o.table_number,
        customer_name: o.customer_name,
        total: Number(o.total || 0),
        order_type: o.order_type,
        source: o.source,
      };

      setNotices((prev) => {
        if (prev.some((n) => n.id === notice.id)) return prev;
        return [notice, ...prev].slice(0, 4);
      });

      toast({
        title: '🔔 নতুন অর্ডার রান্নার জন্য',
        description: `${tableLabel} · ${o.customer_name} · ৳${notice.total}`,
      });

      window.setTimeout(() => {
        setNotices((prev) => prev.filter((n) => n.id !== notice.id));
      }, 12000);
    });

    // Seed any newly observed non-cookable IDs so a later status flip doesn't re-fire
    orders.forEach((o) => seen.current.add(o.id));
  }, [data]);

  const dismiss = (id: string) => setNotices((prev) => prev.filter((n) => n.id !== id));

  if (notices.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[60] flex flex-col gap-2 w-[min(360px,calc(100vw-2rem))] pointer-events-none">
      {notices.map((n) => {
        const isPOS = n.source === 'pos';
        const isBooking = n.source === 'booking' || n.source === 'reservation';
        const isDineIn = !n.order_type || n.order_type === 'dine_in';
        const Icon = isPOS ? Receipt : isBooking ? Calendar : isDineIn ? Utensils : ShoppingBag;
        const label = isPOS
          ? '🧾 POS Counter'
          : isBooking
            ? '📅 Booking'
            : isDineIn
              ? `টেবিল ${n.table_number}`
              : n.order_type === 'pre_order_takeaway'
                ? '🥡 টেকঅ্যাওয়ে'
                : '⏰ প্রি-অর্ডার';
        return (
          <div
            key={n.id}
            className="pointer-events-auto rounded-2xl border-2 border-primary/40 bg-card shadow-2xl p-3 flex items-start gap-3 animate-in slide-in-from-right-4 fade-in"
            role="alert"
          >
            <div className="w-10 h-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 animate-pulse">
              <Icon className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-primary" />
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-primary">নতুন অর্ডার</p>
              </div>
              <p className="font-bold text-sm leading-tight mt-0.5 truncate">
                {label}
                <span className="text-muted-foreground font-normal"> · {n.customer_name}</span>
              </p>
              <p className="text-xs text-muted-foreground tabular-nums mt-0.5">৳{n.total}</p>
            </div>
            <button
              onClick={() => dismiss(n.id)}
              className="text-muted-foreground hover:text-foreground shrink-0 p-1 -m-1"
              aria-label="বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
