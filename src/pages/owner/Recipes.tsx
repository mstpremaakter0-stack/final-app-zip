import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChefHat, Plus, Trash2, TrendingUp, TrendingDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { useRestaurantTier } from '@/hooks/useRestaurantTier';
import { FeatureGate } from '@/components/FeatureGate';
import { useInventoryList } from '@/hooks/useInventory';
import { useMenuRecipe, useRecipeMutations, useRecipeCost } from '@/hooks/useRecipes';

interface MenuItem { id: string; name: string; price: number; category: string; }

export default function RecipesPage() {
  const { t } = useTranslation();
  const { data: restaurant } = useOwnerRestaurant();
  const { isLoading: tierLoading } = useRestaurantTier(restaurant?.id);
  const { data: inventory = [] } = useInventoryList(restaurant?.id);

  const { data: menuItems = [] } = useQuery({
    queryKey: ['menu-items-recipe', restaurant?.id],
    enabled: !!restaurant?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('menu_items').select('id, name, price, category')
        .eq('restaurant_id', restaurant!.id)
        .order('category').order('name');
      if (error) throw error;
      return (data ?? []) as MenuItem[];
    },
  });

  const [selectedId, setSelectedId] = useState<string | undefined>();
  const selected = menuItems.find((m) => m.id === selectedId);

  if (tierLoading) return <div className="p-6"><div className="animate-pulse h-32 bg-muted rounded-xl" /></div>;

  return (
    <FeatureGate feature="inventory_management" blockEntirePage title={t('ownerRecipes.gateTitle')}>
      <div className="p-4 md:p-6 space-y-4 max-w-5xl">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <ChefHat className="w-6 h-6 text-primary" /> {t('ownerRecipes.title')}
          </h1>
        </div>

        {inventory.length === 0 && (
          <Card className="p-4 border-amber-500/40 bg-amber-500/5 text-sm">
            {t('ownerRecipes.noInventoryWarn')} <strong>{t('ownerRecipes.inventoryWord')}</strong> {t('ownerRecipes.page')}
          </Card>
        )}

        <Card className="p-4">
          <Label className="mb-2 block">{t('ownerRecipes.selectMenuItem')}</Label>
          <Select value={selectedId} onValueChange={setSelectedId}>
            <SelectTrigger><SelectValue placeholder={t('ownerRecipes.chooseDish')} /></SelectTrigger>
            <SelectContent>
              {menuItems.map((m) => (
                <SelectItem key={m.id} value={m.id}>{m.name} — ৳{m.price}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Card>

        {selected && (
          <RecipeEditor menuItem={selected} inventory={inventory} />
        )}
      </div>
    </FeatureGate>
  );
}

const RecipeEditor = ({ menuItem, inventory }: { menuItem: MenuItem; inventory: any[] }) => {
  const { t } = useTranslation();
  const { data: recipe = [] } = useMenuRecipe(menuItem.id);
  const { data: cost = 0 } = useRecipeCost(menuItem.id);
  const m = useRecipeMutations(menuItem.id);
  const [adding, setAdding] = useState({ inventory_item_id: '', quantity_used: 0 });

  const usedIds = new Set(recipe.map((r) => r.inventory_item_id));
  const available = inventory.filter((i) => !usedIds.has(i.id));

  const profit = menuItem.price - cost;
  const margin = menuItem.price > 0 ? (profit / menuItem.price) * 100 : 0;

  const handleAdd = async () => {
    if (!adding.inventory_item_id || adding.quantity_used <= 0) return;
    await m.upsert.mutateAsync(adding);
    setAdding({ inventory_item_id: '', quantity_used: 0 });
  };

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">{t('ownerRecipes.sellPrice')}</p>
          <p className="text-xl font-extrabold">৳{menuItem.price}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">{t('ownerRecipes.recipeCost')}</p>
          <p className="text-xl font-extrabold">৳{cost.toFixed(2)}</p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">{t('ownerRecipes.profit')}</p>
          <p className={`text-xl font-extrabold ${profit >= 0 ? 'text-emerald-600' : 'text-destructive'}`}>
            ৳{profit.toFixed(2)}
          </p>
        </Card>
        <Card className="p-3">
          <p className="text-xs text-muted-foreground">{t('ownerRecipes.margin')}</p>
          <p className={`text-xl font-extrabold flex items-center gap-1 ${margin >= 30 ? 'text-emerald-600' : margin >= 0 ? 'text-amber-600' : 'text-destructive'}`}>
            {margin >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            {margin.toFixed(1)}%
          </p>
        </Card>
      </div>

      <Card className="p-4 space-y-3">
        <h3 className="font-bold">{t('ownerRecipes.ingredients')} ({recipe.length})</h3>
        {recipe.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('ownerRecipes.noIngredients')}</p>
        ) : (
          <div className="space-y-2">
            {recipe.map((r) => {
              const lineCost = r.quantity_used * (r.cost_per_unit ?? 0);
              return (
                <div key={r.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-secondary/40">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm">{r.inventory_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.quantity_used} {r.inventory_unit} × ৳{r.cost_per_unit?.toFixed(2)} = ৳{lineCost.toFixed(2)}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => m.remove.mutate(r.id)}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        {available.length > 0 && (
          <div className="border-t pt-3 space-y-2">
            <Label className="text-sm">{t('ownerRecipes.addIngredient')}</Label>
            <div className="flex flex-wrap gap-2">
              <Select value={adding.inventory_item_id} onValueChange={(v) => setAdding({ ...adding, inventory_item_id: v })}>
                <SelectTrigger className="flex-1 min-w-[200px]"><SelectValue placeholder={t('ownerRecipes.chooseItem')} /></SelectTrigger>
                <SelectContent>
                  {available.map((i) => (
                    <SelectItem key={i.id} value={i.id}>{i.name} ({i.unit})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number" step="any" placeholder={t('ownerRecipes.qty')}
                className="w-28" value={adding.quantity_used || ''}
                onChange={(e) => setAdding({ ...adding, quantity_used: Number(e.target.value) })}
              />
              <Button onClick={handleAdd} disabled={m.upsert.isPending}>
                <Plus className="w-4 h-4 mr-1" /> {t('ownerRecipes.add')}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              {t('ownerRecipes.perDishHelp')}
            </p>
          </div>
        )}
      </Card>
    </>
  );
};
