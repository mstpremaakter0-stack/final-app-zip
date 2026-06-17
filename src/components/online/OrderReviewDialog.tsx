import { useState } from 'react';
import { Star, Loader2, Pencil, Camera } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMyReviewForOrder } from '@/hooks/useOnlineReviews';
import ReviewComposerDialog from './ReviewComposerDialog';

interface Props {
  orderId: string;
  restaurantId: string;
  orderCode?: string;
  items?: Array<{ name: string }>;
  restaurantName?: string;
  riderId?: string | null;
  riderName?: string | null;
}

export default function OrderReviewDialog({
  orderId,
  restaurantId,
  orderCode,
  items,
  restaurantName,
  riderId,
  riderName,
}: Props) {
  const [open, setOpen] = useState(false);
  const { data: existing, isLoading } = useMyReviewForOrder(orderId);

  if (isLoading) {
    return (
      <div className="flex justify-center py-2">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      {existing ? (
        <div className="rounded-xl border border-green-200 bg-green-50 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <p className="font-bold text-green-700 text-sm">🌟 আপনি রিভিউ দিয়েছেন</p>
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs text-[#D6246E] hover:text-[#b91e5d]"
              onClick={() => setOpen(true)}
            >
              <Pencil className="h-3 w-3 mr-1" /> এডিট
            </Button>
          </div>
          <div className="flex justify-center gap-0.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Star
                key={i}
                className={`h-4 w-4 ${
                  i < existing.rating
                    ? 'fill-yellow-400 text-yellow-400'
                    : 'text-muted-foreground/40'
                }`}
              />
            ))}
          </div>
          {existing.comment && (
            <p className="text-xs text-muted-foreground italic text-center">
              "{existing.comment}"
            </p>
          )}
          {existing.photo_urls?.length > 0 && (
            <div className="flex justify-center gap-1.5 pt-1">
              {existing.photo_urls.slice(0, 5).map((u: string, i: number) => (
                <img
                  key={i}
                  src={u}
                  alt=""
                  className="w-12 h-12 rounded object-cover border"
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <Button
          onClick={() => setOpen(true)}
          className="w-full bg-[#D6246E] hover:bg-[#b91e5d]"
        >
          <Star className="h-4 w-4 mr-2 fill-white" /> 🌟 রিভিউ দিন
        </Button>
      )}

      <ReviewComposerDialog
        order={{
          id: orderId,
          restaurant_id: restaurantId,
          order_code: orderCode,
          items,
          restaurants: restaurantName ? { name: restaurantName } : null,
          rider_id: riderId || null,
          rider_name: riderName || null,
        }}
        open={open}
        onOpenChange={setOpen}
        existingReview={existing ?? null}
      />
    </>
  );
}
