import { useState } from 'react';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useExpenses, useAddExpense, useDeleteExpense, useProfitLoss, EXPENSE_CATEGORY_LABEL, ExpenseCategory } from '@/hooks/useExpenses';
import { FeatureGate } from '@/components/FeatureGate';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus, Trash2, TrendingUp, TrendingDown, DollarSign, Receipt } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

const ExpensesPage = () => (
  <FeatureGate feature={'expense_tracker' as any} blockEntirePage title="Expense Tracker">
    <ExpensesInner />
  </FeatureGate>
);

const ExpensesInner = () => {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const [startDate, setStartDate] = useState(daysAgo(30));
  const [endDate, setEndDate] = useState(today());
  const [open, setOpen] = useState(false);

  const { data: expenses = [] } = useExpenses(restaurant?.id, startDate, endDate);
  const { data: pl } = useProfitLoss(restaurant?.id, startDate, endDate);
  const addExpense = useAddExpense();
  const deleteExpense = useDeleteExpense();

  const [form, setForm] = useState({
    category: 'ingredients' as ExpenseCategory,
    amount: '',
    description: '',
    vendor: '',
    expense_date: today(),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant) return;
    await addExpense.mutateAsync({
      restaurant_id: restaurant.id,
      category: form.category,
      amount: Number(form.amount),
      description: form.description || null,
      vendor: form.vendor || null,
      receipt_url: null,
      expense_date: form.expense_date,
      created_by: null,
    } as any);
    setForm({ category: 'ingredients', amount: '', description: '', vendor: '', expense_date: today() });
    setOpen(false);
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-2xl font-extrabold">{t('ownerExpenses.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('ownerExpenses.subtitle')}</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="w-4 h-4 mr-1" />{t('ownerExpenses.newExpense')}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{t('ownerExpenses.addExpense')}</DialogTitle></DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <Label>{t('ownerExpenses.category')}</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v as ExpenseCategory })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(EXPENSE_CATEGORY_LABEL).map(([k, l]) => (
                      <SelectItem key={k} value={k}>{l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t('ownerExpenses.amount')}</Label>
                <Input type="number" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div>
                <Label>{t('ownerExpenses.date')}</Label>
                <Input type="date" required value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
              </div>
              <div>
                <Label>{t('ownerExpenses.vendor')}</Label>
                <Input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
              </div>
              <div>
                <Label>{t('ownerExpenses.description')}</Label>
                <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder={t('ownerExpenses.descPlaceholder')} />
              </div>
              <Button type="submit" className="w-full" disabled={addExpense.isPending}>{t('ownerExpenses.save')}</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Date range */}
      <Card className="p-4 flex flex-wrap items-end gap-3">
        <div>
          <Label className="text-xs">{t('ownerExpenses.start')}</Label>
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-40" />
        </div>
        <div>
          <Label className="text-xs">{t('ownerExpenses.end')}</Label>
          <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-40" />
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="outline" onClick={() => { setStartDate(daysAgo(7)); setEndDate(today()); }}>{t('ownerExpenses.days7')}</Button>
          <Button size="sm" variant="outline" onClick={() => { setStartDate(daysAgo(30)); setEndDate(today()); }}>{t('ownerExpenses.days30')}</Button>
        </div>
      </Card>

      {/* P&L summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-4">
          <DollarSign className="w-5 h-5 text-primary mb-2" />
          <p className="text-xs text-muted-foreground">{t('ownerExpenses.revenue')}</p>
          <p className="text-xl font-bold">৳{Number(pl?.revenue ?? 0).toFixed(0)}</p>
          <p className="text-[10px] text-muted-foreground">{t('ownerExpenses.ordersCount', { count: pl?.order_count ?? 0 })}</p>
        </Card>
        <Card className="p-4">
          <TrendingDown className="w-5 h-5 text-destructive mb-2" />
          <p className="text-xs text-muted-foreground">{t('ownerExpenses.platformFees')}</p>
          <p className="text-xl font-bold">৳{Number(pl?.platform_fees ?? 0).toFixed(0)}</p>
        </Card>
        <Card className="p-4">
          <Receipt className="w-5 h-5 text-destructive mb-2" />
          <p className="text-xs text-muted-foreground">{t('ownerExpenses.expenses')}</p>
          <p className="text-xl font-bold">৳{Number(pl?.expenses ?? 0).toFixed(0)}</p>
        </Card>
        <Card className={`p-4 ${Number(pl?.net_profit ?? 0) >= 0 ? 'border-primary' : 'border-destructive'}`}>
          <TrendingUp className="w-5 h-5 text-primary mb-2" />
          <p className="text-xs text-muted-foreground">{t('ownerExpenses.netProfit')}</p>
          <p className={`text-xl font-bold ${Number(pl?.net_profit ?? 0) < 0 ? 'text-destructive' : 'text-primary'}`}>
            ৳{Number(pl?.net_profit ?? 0).toFixed(0)}
          </p>
        </Card>
      </div>

      {/* Expense breakdown */}
      {pl?.expense_breakdown && Object.keys(pl.expense_breakdown).length > 0 && (
        <Card className="p-4">
          <h3 className="font-bold mb-3">{t('ownerExpenses.byCategory')}</h3>
          <div className="space-y-2">
            {Object.entries(pl.expense_breakdown as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([cat, amt]) => {
              const pct = pl.expenses > 0 ? (amt / pl.expenses) * 100 : 0;
              return (
                <div key={cat}>
                  <div className="flex justify-between text-sm mb-1">
                    <span>{EXPENSE_CATEGORY_LABEL[cat as ExpenseCategory] ?? cat}</span>
                    <span className="font-bold">৳{amt.toFixed(0)} <span className="text-xs text-muted-foreground">({pct.toFixed(0)}%)</span></span>
                  </div>
                  <div className="h-2 bg-secondary rounded"><div className="h-full bg-primary rounded" style={{ width: `${pct}%` }} /></div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Expense list */}
      <Card className="p-0 overflow-hidden">
        <div className="p-4 border-b border-border"><h3 className="font-bold">{t('ownerExpenses.allExpenses', { count: expenses.length })}</h3></div>
        {expenses.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{t('ownerExpenses.empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary text-left">
                <tr>
                  <th className="p-3">{t('ownerExpenses.thDate')}</th>
                  <th className="p-3">{t('ownerExpenses.thCategory')}</th>
                  <th className="p-3">{t('ownerExpenses.thDesc')}</th>
                  <th className="p-3">{t('ownerExpenses.thAmount')}</th>
                  <th className="p-3"></th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id} className="border-t border-border">
                    <td className="p-3">{e.expense_date}</td>
                    <td className="p-3">{EXPENSE_CATEGORY_LABEL[e.category]}</td>
                    <td className="p-3">
                      {e.description || '-'}
                      {e.vendor && <span className="text-xs text-muted-foreground block">{e.vendor}</span>}
                    </td>
                    <td className="p-3 font-bold">৳{Number(e.amount).toFixed(2)}</td>
                    <td className="p-3">
                      <Button size="icon" variant="ghost" onClick={() => deleteExpense.mutate(e.id)}>
                        <Trash2 className="w-4 h-4 text-destructive" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

export default ExpensesPage;
