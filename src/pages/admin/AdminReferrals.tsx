import { useAllReferrals } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Loader2, Gift } from 'lucide-react';

export default function AdminReferrals() {
  const { data, isLoading } = useAllReferrals();
  const leaderboard: Record<string, number> = {};
  (data || []).forEach((r: any) => { leaderboard[r.referrer_phone] = (leaderboard[r.referrer_phone] || 0) + 1; });
  const top = Object.entries(leaderboard).sort((a, b) => b[1] - a[1]).slice(0, 20);
  const converted = (data || []).filter((r: any) => r.status === 'converted').length;

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Gift className="w-6 h-6" />রেফারেল</h1>
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4"><p className="text-xs text-muted-foreground">মোট রেফার</p><p className="text-2xl font-bold">{(data || []).length}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Converted</p><p className="text-2xl font-bold">{converted}</p></Card>
      </div>

      <h2 className="font-bold mt-4">Top Referrers</h2>
      {isLoading && <Loader2 className="w-6 h-6 animate-spin" />}
      {top.length === 0 && <p className="text-sm text-muted-foreground">কোন রেফার নেই</p>}
      {top.map(([phone, count], i) => (
        <Card key={phone} className="p-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="font-bold text-lg w-6">#{i + 1}</span>
            <span className="font-mono">{phone}</span>
          </div>
          <span className="text-sm font-bold">{count} রেফার</span>
        </Card>
      ))}
    </div>
  );
}
