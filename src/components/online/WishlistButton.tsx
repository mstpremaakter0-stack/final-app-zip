import { Heart } from 'lucide-react';
import { useWishlistIds, useToggleWishlist } from '@/hooks/useWishlist';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';

export default function WishlistButton({
  menuItemId,
  restaurantId,
  size = 'sm',
  className,
}: {
  menuItemId: string;
  restaurantId: string;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const { user } = useAuth();
  const { data: ids } = useWishlistIds();
  const toggle = useToggleWishlist();
  const nav = useNavigate();
  const on = ids?.has(menuItemId) || false;
  const dim = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9';
  const icon = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';

  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        if (!user) {
          toast.error('Wishlist এর জন্য Login করুন');
          nav('/order/account');
          return;
        }
        toggle.mutate({ menuItemId, restaurantId, currentlyOn: on });
      }}
      className={`${dim} rounded-full bg-white/95 shadow flex items-center justify-center active:scale-95 transition ${className || ''}`}
      aria-label={on ? 'Remove from wishlist' : 'Add to wishlist'}
    >
      <Heart className={`${icon} ${on ? 'fill-red-500 text-red-500' : 'text-gray-500'}`} />
    </button>
  );
}
