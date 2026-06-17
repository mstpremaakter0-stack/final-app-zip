import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { KitchenView } from '@/components/kitchen/KitchenView';
import { NewOrderNotifier } from '@/components/owner/NewOrderNotifier';
import { OnlineOrdersPanel } from '@/components/owner/OnlineOrdersPanel';
import KitchenCapacityCard from '@/components/owner/KitchenCapacityCard';

const Kitchen = () => {
  const { data: restaurant } = useOwnerRestaurant();
  if (!restaurant?.id) return null;
  return (
    <>
      <NewOrderNotifier restaurantId={restaurant.id} viewHref="/owner/kitchen" triggerOn="confirmed" />
      <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
        <KitchenCapacityCard restaurantId={restaurant.id} />
        <OnlineOrdersPanel restaurantId={restaurant.id} mode="kitchen" />
      </div>
      <KitchenView restaurantId={restaurant.id} mode="owner" />
    </>
  );
};

export default Kitchen;
