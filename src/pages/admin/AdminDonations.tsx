import { useDonations, useUpdateDonation } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, Loader2, Heart } from 'lucide-react';

export default function AdminDonations() {
  const { data, isLoading } = useDonations();
  const update = useUpdateDonation();

  const total = (data || []).filter((d: any) => d.status === 'verified').reduce((s: number, d: any) => s + Number(d.amount), 0);

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Heart className="w-6 h-6 text-red-500" />দান</h1>
        <p className="text-sm text-muted-foreground">মোট verified: ৳{total.toLocaleString()}</p>
      </div>
      {isLoading && <Loader2 className="w-6 h-6 animate-spin" />}
      {data?.length === 0 && <p className="text-sm text-muted-foreground">কোন দান নেই</p>}
      {data?.map((d: any) => (
        <Card key={d.id} className="p-4 flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-bold">৳{Number(d.amount).toLocaleString()}</p>
              <Badge className={d.status === 'verified' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}>{d.status}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">{d.donor_name || 'Anonymous'} · {d.phone || '-'}</p>
            <p className="text-xs">{d.payment_method} · TrxID: <span className="font-mono">{d.trx_id || '-'}</span></p>
            {d.message && <p className="text-xs italic mt-1">"{d.message}"</p>}
          </div>
          {d.status === 'pending' && (
            <Button size="sm" onClick={() => update.mutate({ id: d.id, patch: { status: 'verified', verified_at: new Date().toISOString() } })}>
              <CheckCircle className="w-4 h-4 mr-1" />Verify
            </Button>
          )}
        </Card>
      ))}
    </div>
  );
}
