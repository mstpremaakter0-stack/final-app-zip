import { useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Heart, Plus, Trash2 } from 'lucide-react';
import { useWishlist, useToggleWishlist } from '@/hooks/useWishlist';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';

export default function WishlistDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { data: items = [], isLoading } = useWishlist();
  const toggle = useToggleWishlist();

  const grouped = useMemo(() => {
    const m = new Map<string, { restaurant: any; items: any[] }>();
    items.forEach((w: any) => {
      const rid = w.restaurant_id;
      if (!m.has(rid)) m.set(rid, { restaurant: w.restaurants, items: [] });
      m.get(rid)!.items.push(w);
    });
    return [...m.values()];
  }, [items]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Heart className="h-4 w-4 fill-red-500 text-red-500" /> আমার Wishlist
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <p className="text-sm text-muted-foreground text-center py-8">লোড হচ্ছে...</p>
        ) : items.length === 0 ? (
          <div className="text-center py-8 space-y-2">
            <Heart className="h-10 w-10 text-muted-foreground mx-auto" />
            <p className="text-sm text-muted-foreground">এখনো কোনো favorite নেই</p>
            <p className="text-xs text-muted-foreground">খাবারে ❤️ icon চাপুন save করতে</p>
          </div>
        ) : (
          <div className="space-y-4">
            {grouped.map(({ restaurant, items: list }) => (
              <div key={restaurant.id}>
                <Link to={`/order/r/${restaurant.slug}`} onClick={() => onOpenChange(false)} className="text-xs font-bold text-primary">
                  {restaurant.name} →
                </Link>
                <div className="mt-1.5 space-y-2">
                  {list.map((w: any) => {
                    const it = w.menu_items;
                    if (!it) return null;
                    const price = Number(it.online_price ?? it.price);
                    return (
                      <div key={w.id} className="flex gap-2 items-center bg-muted/40 rounded-lg p-2">
                        <div className="w-12 h-12 rounded bg-muted overflow-hidden shrink-0">
                          {(it.online_image || it.image) && (
                            <img src={it.online_image || it.image} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async"/>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold truncate">{it.name_bn || it.name}</p>
                          <p className="text-xs text-red-500 font-bold">৳{price}</p>
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => toggle.mutate({ menuItemId: it.id, restaurantId: restaurant.id, currentlyOn: true })}
                          className="h-8 w-8"
                          aria-label="remove"
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
