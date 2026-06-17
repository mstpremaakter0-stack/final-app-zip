import { Coins, TrendingUp, Users, ExternalLink, Loader2 } from 'lucide-react';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { SkeletonList } from '@/components/admin/AdminSkeleton';
import { Link } from 'react-router-dom';
import { useAdminLoyaltyOffersLog } from '@/hooks/useLoyaltyOffers';

const AdminLoyaltyOffers = () => {
  const { data: offers = [], isLoading } = useAdminLoyaltyOffersLog();

  const totalUses = offers.reduce((s, o) => s + (o.use_count || 0), 0);
  const totalDiscount = offers.reduce((s, o) => s + Number(o.total_discount || 0), 0);
  const totalCustomers = offers.reduce((s, o) => s + (o.unique_customers || 0), 0);

  return (
    <div className="px-4 py-6 max-w-6xl mx-auto space-y-6">
      <div>
        <div className="flex items-center gap-2 mb-1">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Coins className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-extrabold">Loyalty Offers Log</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Sob restaurant-er loyalty member discount-er usage analytics
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatCard
          label="মোট ব্যবহার"
          value={totalUses.toLocaleString()}
          icon={<TrendingUp className="w-4 h-4" />}
        />
        <StatCard
          label="মোট discount দেয়া"
          value={`৳${totalDiscount.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
          icon={<Coins className="w-4 h-4" />}
        />
        <StatCard
          label="Unique customers"
          value={totalCustomers.toLocaleString()}
          icon={<Users className="w-4 h-4" />}
        />
      </div>

      {/* Table */}
      {isLoading ? (
        <SkeletonList rows={5} />
      ) : offers.length === 0 ? (
        <AdminEmptyState
          icon={Coins}
          title="কোনো Loyalty Offer নেই"
          description="Restaurant owner রা loyalty offer তৈরি করলে এখানে দেখা যাবে।"
          colorClass="text-amber-600"
          bgClass="bg-amber-500/10"
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Restaurant</th>
                <th className="text-left px-4 py-3 font-semibold">Offer</th>
                <th className="text-right px-4 py-3 font-semibold">%</th>
                <th className="text-right px-4 py-3 font-semibold">Uses</th>
                <th className="text-right px-4 py-3 font-semibold">Discount given</th>
                <th className="text-right px-4 py-3 font-semibold">Customers</th>
                <th className="text-center px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {offers.map((o) => (
                <tr key={o.offer_id} className="hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <Link
                      to={`/admin-portal-x7k9/restaurants/${o.restaurant_id}`}
                      className="font-semibold text-primary hover:underline inline-flex items-center gap-1"
                    >
                      {o.restaurant_name}
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                    <p className="text-[11px] text-muted-foreground">/{o.restaurant_slug}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{o.title}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(o.created_at).toLocaleDateString()}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-primary">
                    {o.discount_percent}%
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">{o.use_count}</td>
                  <td className="px-4 py-3 text-right">
                    ৳{Number(o.total_discount).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </td>
                  <td className="px-4 py-3 text-right">{o.unique_customers}</td>
                  <td className="px-4 py-3 text-center">
                    {o.is_active ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                        Active
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                        Off
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const StatCard = ({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) => (
  <div className="rounded-2xl border border-border bg-card p-4">
    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-semibold uppercase">
      {icon} {label}
    </div>
    <div className="mt-1 text-2xl font-extrabold">{value}</div>
  </div>
);

export default AdminLoyaltyOffers;
