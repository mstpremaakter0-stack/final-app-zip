import { useState } from 'react';
import { useDeliveryPricingTiers, useSaveDeliveryTier, useDeleteDeliveryTier, DeliveryTier } from '@/hooks/useDeliveryPricing';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { Trash2, Plus, Save } from 'lucide-react';

type Draft = Partial<DeliveryTier> & { _tmp?: boolean };

export default function AdminDeliveryPricing() {
  const { data: tiers = [], isLoading } = useDeliveryPricingTiers();
  const save = useSaveDeliveryTier();
  const del = useDeleteDeliveryTier();
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

  const getRow = (t: DeliveryTier): Draft => drafts[t.id] ?? t;

  const update = (id: string, patch: Partial<DeliveryTier>) =>
    setDrafts((d) => ({ ...d, [id]: { ...(d[id] ?? tiers.find((t) => t.id === id) ?? {}), ...patch } }));

  const handleSave = async (id: string) => {
    const row = drafts[id];
    if (!row) return;
    try {
      await save.mutateAsync({ ...row, id: row._tmp ? undefined : id });
      setDrafts((d) => {
        const n = { ...d }; delete n[id]; return n;
      });
      toast.success('সেভ হয়েছে');
    } catch (e: any) {
      toast.error(e.message || 'সমস্যা হয়েছে');
    }
  };

  const handleAdd = () => {
    const tmpId = `tmp-${Date.now()}`;
    const nextSort = Math.max(0, ...tiers.map((t) => t.sort_order)) + 1;
    setDrafts((d) => ({ ...d, [tmpId]: { _tmp: true, min_km: 0, max_km: 1, restaurant_charge: 0, rider_payout: 0, active: true, sort_order: nextSort } }));
  };

  const handleDelete = async (id: string, isTmp: boolean) => {
    if (isTmp) {
      setDrafts((d) => { const n = { ...d }; delete n[id]; return n; });
      return;
    }
    if (!confirm('এই tier delete করবেন?')) return;
    try {
      await del.mutateAsync(id);
      toast.success('Delete হয়েছে');
    } catch (e: any) {
      toast.error(e.message || 'সমস্যা');
    }
  };

  const tmpRows = Object.entries(drafts).filter(([, d]) => d._tmp);
  const allRows: Array<{ id: string; row: Draft; isTmp: boolean }> = [
    ...tiers.map((t) => ({ id: t.id, row: getRow(t), isTmp: false })),
    ...tmpRows.map(([id, row]) => ({ id, row, isTmp: true })),
  ];

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold">🛵 Delivery Pricing Tiers</h1>
        <p className="text-sm text-muted-foreground mt-1">
          KM-range অনুযায়ী Restaurant কত দিবে আর Rider কত পাবে সেট করুন। অর্ডার যখন বসবে তখন distance অনুযায়ী এই tier থেকে fee নেওয়া হবে।
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Pricing tiers</CardTitle>
          <Button size="sm" onClick={handleAdd}><Plus className="w-4 h-4 mr-1" /> নতুন tier</Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}
          {!isLoading && allRows.length === 0 && <p className="text-sm text-muted-foreground">এখনো কোনো tier নেই</p>}

          <div className="hidden md:grid md:grid-cols-[1fr_1fr_1fr_1fr_1fr_auto_auto] gap-2 text-[11px] font-bold uppercase text-muted-foreground px-2">
            <div>Min KM</div>
            <div>Max KM</div>
            <div>Restaurant দিবে (৳)</div>
            <div>Rider পাবে (৳)</div>
            <div>Order</div>
            <div>Active</div>
            <div></div>
          </div>

          {allRows.map(({ id, row, isTmp }) => {
            const dirty = drafts[id] !== undefined;
            return (
              <div key={id} className="grid grid-cols-2 md:grid-cols-[1fr_1fr_1fr_1fr_1fr_auto_auto] gap-2 items-center bg-muted/30 p-2 rounded-lg">
                <Input type="number" step="0.1" value={row.min_km ?? ''} onChange={(e) => update(id, { min_km: Number(e.target.value) })} placeholder="Min" />
                <Input type="number" step="0.1" value={row.max_km ?? ''} onChange={(e) => update(id, { max_km: Number(e.target.value) })} placeholder="Max" />
                <Input type="number" value={row.restaurant_charge ?? ''} onChange={(e) => update(id, { restaurant_charge: Number(e.target.value) })} placeholder="৳" />
                <Input type="number" value={row.rider_payout ?? ''} onChange={(e) => update(id, { rider_payout: Number(e.target.value) })} placeholder="৳" />
                <Input type="number" value={row.sort_order ?? 0} onChange={(e) => update(id, { sort_order: Number(e.target.value) })} placeholder="0" />
                <Switch checked={row.active ?? true} onCheckedChange={(v) => update(id, { active: v })} />
                <div className="flex gap-1">
                  {dirty && (
                    <Button size="sm" onClick={() => handleSave(id)} disabled={save.isPending}>
                      <Save className="w-4 h-4" />
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => handleDelete(id, isTmp)}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4 text-xs text-muted-foreground space-y-1">
          <p>💡 Restaurant charge = customer যা delivery fee দিবে (restaurant এর invoice এ যাবে)।</p>
          <p>💡 Rider payout = rider এই অর্ডার delivery করলে wallet এ যা পাবে।</p>
          <p>💡 দুটোর difference platform এর margin।</p>
        </CardContent>
      </Card>
    </div>
  );
}
