import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Plus, Package, AlertTriangle, TrendingUp, Edit, Trash2, ShoppingCart, Trash, Wrench } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useRestaurantTier } from '@/hooks/useRestaurantTier';
import { FeatureGate } from '@/components/FeatureGate';
import {
  useInventoryList, useInventoryMutations, useInventoryReport, useInventoryTransactions,
  type InventoryItem, type InventoryUnit,
} from '@/hooks/useInventory';

const UNITS: InventoryUnit[] = ['kg', 'g', 'l', 'ml', 'pcs', 'pack', 'box'];

export default function InventoryPage() {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { isLoading: tierLoading } = useRestaurantTier(restaurant?.id);
  const { data: items = [], isLoading } = useInventoryList(restaurant?.id);
  const { data: report } = useInventoryReport(restaurant?.id);
  const { data: txs = [] } = useInventoryTransactions(restaurant?.id);
  const m = useInventoryMutations(restaurant?.id);

  const TX_LABEL: Record<string, { label: string; cls: string }> = {
    purchase: { label: t('ownerInventory.txPurchase'), cls: 'bg-emerald-500/10 text-emerald-600' },
    sale: { label: t('ownerInventory.txSale'), cls: 'bg-blue-500/10 text-blue-600' },
    wastage: { label: t('ownerInventory.txWastage'), cls: 'bg-destructive/10 text-destructive' },
    adjustment: { label: t('ownerInventory.txAdjustment'), cls: 'bg-amber-500/10 text-amber-700' },
    initial: { label: t('ownerInventory.txInitial'), cls: 'bg-muted text-muted-foreground' },
  };

  const [addOpen, setAddOpen] = useState(false);
  const [editItem, setEditItem] = useState<InventoryItem | null>(null);
  const [actionItem, setActionItem] = useState<InventoryItem | null>(null);
  const [actionType, setActionType] = useState<'purchase' | 'wastage' | 'adjust' | null>(null);
  const [form, setForm] = useState({
    name: '', unit: 'pcs' as InventoryUnit, current_stock: 0,
    low_stock_alert: 0, cost_per_unit: 0, supplier: '',
  });
  const [actionForm, setActionForm] = useState({ quantity: 0, unit_cost: 0, new_stock: 0, note: '' });

  const lowStock = items.filter((i) => i.current_stock <= i.low_stock_alert);

  const resetForm = () => setForm({ name: '', unit: 'pcs', current_stock: 0, low_stock_alert: 0, cost_per_unit: 0, supplier: '' });

  const openEdit = (item: InventoryItem) => {
    setEditItem(item);
    setForm({
      name: item.name, unit: item.unit, current_stock: item.current_stock,
      low_stock_alert: item.low_stock_alert, cost_per_unit: item.cost_per_unit,
      supplier: item.supplier || '',
    });
  };

  const handleSave = async () => {
    if (!form.name.trim()) return;
    if (editItem) {
      await m.update.mutateAsync({ id: editItem.id, ...form });
      setEditItem(null);
    } else {
      await m.create.mutateAsync(form);
      setAddOpen(false);
    }
    resetForm();
  };

  const openAction = (item: InventoryItem, type: 'purchase' | 'wastage' | 'adjust') => {
    setActionItem(item);
    setActionType(type);
    setActionForm({ quantity: 0, unit_cost: item.cost_per_unit, new_stock: item.current_stock, note: '' });
  };

  const handleAction = async () => {
    if (!actionItem || !actionType) return;
    if (actionType === 'purchase') {
      await m.purchase.mutateAsync({ id: actionItem.id, quantity: actionForm.quantity, unit_cost: actionForm.unit_cost, note: actionForm.note });
    } else if (actionType === 'wastage') {
      await m.wastage.mutateAsync({ id: actionItem.id, quantity: actionForm.quantity, note: actionForm.note });
    } else {
      await m.adjust.mutateAsync({ id: actionItem.id, new_stock: actionForm.new_stock, note: actionForm.note });
    }
    setActionItem(null);
    setActionType(null);
  };

  if (tierLoading || isLoading) {
    return <div className="p-6"><div className="animate-pulse h-32 bg-muted rounded-xl" /></div>;
  }

  return (
    <FeatureGate feature="inventory_management" blockEntirePage title={t('ownerInventory.gateTitle')}>
      <div className="p-4 md:p-6 space-y-4 max-w-6xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-extrabold flex items-center gap-2">
              <Package className="w-6 h-6 text-primary" /> {t('ownerInventory.title')}
            </h1>
            <p className="text-sm text-muted-foreground">{t('ownerInventory.subtitle')}</p>
          </div>
          <Dialog open={addOpen} onOpenChange={(o) => { setAddOpen(o); if (!o) resetForm(); }}>
            <DialogTrigger asChild>
              <Button className="rounded-xl"><Plus className="w-4 h-4 mr-1" /> {t('ownerInventory.addItem')}</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>{t('ownerInventory.addDialogTitle')}</DialogTitle></DialogHeader>
              <ItemForm form={form} setForm={setForm} onSave={handleSave} saving={m.create.isPending} />
            </DialogContent>
          </Dialog>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label={t('ownerInventory.stockValue')} value={`৳${Number(report?.total_stock_value || 0).toFixed(0)}`} icon={<Package className="w-4 h-4" />} />
          <StatCard label={t('ownerInventory.purchases30d')} value={`৳${Number(report?.purchases_value || 0).toFixed(0)}`} icon={<TrendingUp className="w-4 h-4 text-emerald-600" />} />
          <StatCard label={t('ownerInventory.wastage30d')} value={`৳${Number(report?.wastage_value || 0).toFixed(0)}`} icon={<Trash className="w-4 h-4 text-destructive" />} />
          <StatCard label={t('ownerInventory.lowStock')} value={String(report?.low_stock_count || 0)} icon={<AlertTriangle className="w-4 h-4 text-amber-600" />} />
        </div>

        {lowStock.length > 0 && (
          <Card className="p-4 border-amber-500/30 bg-amber-500/5">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h3 className="font-bold text-sm">{t('ownerInventory.lowStockAlert')} ({lowStock.length})</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {lowStock.map((i) => (
                <Badge key={i.id} variant="outline" className="border-amber-500/40">
                  {i.name}: {i.current_stock} {i.unit}
                </Badge>
              ))}
            </div>
          </Card>
        )}

        <Tabs defaultValue="items">
          <TabsList>
            <TabsTrigger value="items">{t('ownerInventory.tabItems')} ({items.length})</TabsTrigger>
            <TabsTrigger value="history">{t('ownerInventory.tabHistory')}</TabsTrigger>
          </TabsList>

          <TabsContent value="items" className="space-y-2">
            {items.length === 0 ? (
              <Card className="p-8 text-center text-muted-foreground">
                <Package className="w-10 h-10 mx-auto mb-2 opacity-50" />
                <p>{t('ownerInventory.emptyItems')}</p>
              </Card>
            ) : (
              items.map((item) => {
                const isLow = item.current_stock <= item.low_stock_alert;
                return (
                  <Card key={item.id} className={`p-3 ${isLow ? 'border-amber-500/40' : ''}`}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex-1 min-w-[200px]">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold">{item.name}</h3>
                          {isLow && <Badge variant="outline" className="text-xs border-amber-500/40 text-amber-700">{t('ownerInventory.lowBadge')}</Badge>}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {item.current_stock} {item.unit} · ৳{item.cost_per_unit}/{item.unit}
                          {item.supplier && ` · ${item.supplier}`}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        <Button size="sm" variant="outline" onClick={() => openAction(item, 'purchase')}>
                          <ShoppingCart className="w-3.5 h-3.5 mr-1" /> {t('ownerInventory.buy')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => openAction(item, 'wastage')}>
                          <Trash className="w-3.5 h-3.5 mr-1" /> {t('ownerInventory.waste')}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => openAction(item, 'adjust')}>
                          <Wrench className="w-3.5 h-3.5 mr-1" /> {t('ownerInventory.adjust')}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => openEdit(item)}>
                          <Edit className="w-3.5 h-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => m.remove.mutate(item.id)}>
                          <Trash2 className="w-3.5 h-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })
            )}
          </TabsContent>

          <TabsContent value="history" className="space-y-2">
            {txs.length === 0 ? (
              <Card className="p-6 text-center text-muted-foreground text-sm">{t('ownerInventory.noTransactions')}</Card>
            ) : (
              txs.slice(0, 100).map((tx) => {
                const meta = TX_LABEL[tx.type] ?? TX_LABEL.adjustment;
                const item = items.find((i) => i.id === tx.inventory_item_id);
                return (
                  <Card key={tx.id} className="p-3 flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge className={meta.cls}>{meta.label}</Badge>
                        <span className="font-medium text-sm">{item?.name ?? 'Item'}</span>
                      </div>
                      {tx.note && <p className="text-xs text-muted-foreground mt-0.5">{tx.note}</p>}
                      <p className="text-[11px] text-muted-foreground">{new Date(tx.created_at).toLocaleString()}</p>
                    </div>
                    <div className="text-right">
                      <p className={`font-bold text-sm ${tx.quantity < 0 ? 'text-destructive' : 'text-emerald-600'}`}>
                        {tx.quantity > 0 ? '+' : ''}{tx.quantity} {item?.unit ?? ''}
                      </p>
                      {tx.total_cost != null && (
                        <p className="text-xs text-muted-foreground">৳{Math.abs(Number(tx.total_cost)).toFixed(0)}</p>
                      )}
                    </div>
                  </Card>
                );
              })
            )}
          </TabsContent>
        </Tabs>

        {/* Edit dialog */}
        <Dialog open={!!editItem} onOpenChange={(o) => { if (!o) { setEditItem(null); resetForm(); } }}>
          <DialogContent>
            <DialogHeader><DialogTitle>{t('ownerInventory.editDialogTitle')}</DialogTitle></DialogHeader>
            <ItemForm form={form} setForm={setForm} onSave={handleSave} saving={m.update.isPending} />
          </DialogContent>
        </Dialog>

        {/* Action dialog (purchase/wastage/adjust) */}
        <Dialog open={!!actionItem} onOpenChange={(o) => { if (!o) { setActionItem(null); setActionType(null); } }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {actionType === 'purchase' && t('ownerInventory.actionPurchase')}
                {actionType === 'wastage' && t('ownerInventory.actionWastage')}
                {actionType === 'adjust' && t('ownerInventory.actionAdjust')}
                {actionItem && ` — ${actionItem.name}`}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              {actionType === 'adjust' ? (
                <>
                  <div>
                    <Label>{t('ownerInventory.newStock')} ({t('ownerInventory.current')}: {actionItem?.current_stock} {actionItem?.unit})</Label>
                    <Input type="number" step="any" value={actionForm.new_stock}
                      onChange={(e) => setActionForm({ ...actionForm, new_stock: Number(e.target.value) })} />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <Label>{t('ownerInventory.quantity')} ({actionItem?.unit})</Label>
                    <Input type="number" step="any" value={actionForm.quantity || ''}
                      onChange={(e) => setActionForm({ ...actionForm, quantity: Number(e.target.value) })} />
                  </div>
                  {actionType === 'purchase' && (
                    <div>
                      <Label>{t('ownerInventory.costPerUnit')} {actionItem?.unit} (৳)</Label>
                      <Input type="number" step="any" value={actionForm.unit_cost || ''}
                        onChange={(e) => setActionForm({ ...actionForm, unit_cost: Number(e.target.value) })} />
                    </div>
                  )}
                </>
              )}
              <div>
                <Label>{t('ownerInventory.note')}</Label>
                <Input value={actionForm.note} onChange={(e) => setActionForm({ ...actionForm, note: e.target.value })} />
              </div>
              <Button className="w-full" onClick={handleAction}
                disabled={m.purchase.isPending || m.wastage.isPending || m.adjust.isPending}>
                {t('ownerInventory.confirm')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </FeatureGate>
  );
}

const StatCard = ({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) => (
  <Card className="p-3">
    <div className="flex items-center justify-between">
      <p className="text-xs text-muted-foreground">{label}</p>
      {icon}
    </div>
    <p className="text-xl font-extrabold mt-1">{value}</p>
  </Card>
);

const ItemForm = ({ form, setForm, onSave, saving }: any) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      <div>
        <Label>{t('ownerInventory.itemName')} *</Label>
        <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('ownerInventory.namePlaceholder')} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>{t('ownerInventory.unit')}</Label>
          <Select value={form.unit} onValueChange={(v) => setForm({ ...form, unit: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{t('ownerInventory.costPerUnit')} {t('ownerInventory.unit')} (৳)</Label>
          <Input type="number" step="any" value={form.cost_per_unit}
            onChange={(e) => setForm({ ...form, cost_per_unit: Number(e.target.value) })} />
        </div>
        <div>
          <Label>{t('ownerInventory.currentStock')}</Label>
          <Input type="number" step="any" value={form.current_stock}
            onChange={(e) => setForm({ ...form, current_stock: Number(e.target.value) })} />
        </div>
        <div>
          <Label>{t('ownerInventory.lowStockAlertField')}</Label>
          <Input type="number" step="any" value={form.low_stock_alert}
            onChange={(e) => setForm({ ...form, low_stock_alert: Number(e.target.value) })} />
        </div>
      </div>
      <div>
        <Label>{t('ownerInventory.supplier')}</Label>
        <Input value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} />
      </div>
      <Button className="w-full" onClick={onSave} disabled={saving || !form.name.trim()}>{t('ownerInventory.save')}</Button>
    </div>
  );
};
