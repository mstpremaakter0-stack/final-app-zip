import { useEffect, useState } from 'react';
import { Camera, Loader2, Star, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  useMyReviewForOrder,
  useSubmitOnlineReview,
  useUploadReviewPhotos,
} from '@/hooks/useOnlineReviews';
import { toast } from 'sonner';

const MAX_PHOTOS = 5;

function Stars({
  value,
  onChange,
  size = 'md',
}: {
  value: number;
  onChange?: (n: number) => void;
  size?: 'sm' | 'md' | 'lg';
}) {
  const cls = size === 'lg' ? 'h-8 w-8' : size === 'sm' ? 'h-3.5 w-3.5' : 'h-5 w-5';
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(n)}
          className={onChange ? 'transition hover:scale-110' : 'cursor-default'}
        >
          <Star
            className={`${cls} ${
              n <= value ? 'fill-yellow-400 text-yellow-400' : 'text-muted-foreground/40'
            }`}
          />
        </button>
      ))}
    </div>
  );
}

export interface ReviewComposerOrder {
  id: string;
  restaurant_id: string;
  order_code?: string;
  items?: Array<{ name: string }>;
  restaurants?: { name?: string } | null;
  rider_id?: string | null;
  rider_name?: string | null;
  riders?: { name?: string } | null;
}

interface Props {
  order: ReviewComposerOrder;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  existingReview?: any | null;
}

export default function ReviewComposerDialog({ order, open, onOpenChange, existingReview }: Props) {
  // If parent didn't supply existing review, fetch it.
  const { data: fetched } = useMyReviewForOrder(existingReview === undefined ? order.id : undefined);
  const existing = existingReview ?? fetched ?? null;

  const submit = useSubmitOnlineReview();
  const upload = useUploadReviewPhotos();

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [pickedFoods, setPickedFoods] = useState<string[]>([]);
  const [existingPhotos, setExistingPhotos] = useState<string[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [riderRating, setRiderRating] = useState<number>(0);
  const [riderComment, setRiderComment] = useState('');

  // Reset state every time dialog opens / existing review changes
  useEffect(() => {
    if (!open) return;
    setRating(existing?.rating ?? 5);
    setComment(existing?.comment ?? '');
    setPickedFoods(existing?.food_names ?? []);
    setExistingPhotos(existing?.photo_urls ?? []);
    setNewFiles([]);
    setRiderRating(existing?.rider_rating ?? 0);
    setRiderComment(existing?.rider_comment ?? '');
  }, [open, existing]);

  function toggleFood(name: string) {
    setPickedFoods((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]));
  }

  function onPickFiles(fs: FileList | null) {
    if (!fs) return;
    const remaining = MAX_PHOTOS - existingPhotos.length - newFiles.length;
    if (remaining <= 0) {
      toast.error(`সর্বোচ্চ ${MAX_PHOTOS}টি ছবি দিতে পারবেন`);
      return;
    }
    const accepted = Array.from(fs)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, remaining);
    const tooBig = accepted.find((f) => f.size > 5 * 1024 * 1024);
    if (tooBig) {
      toast.error('প্রতিটি ছবি সর্বোচ্চ 5MB');
      return;
    }
    setNewFiles((prev) => [...prev, ...accepted]);
  }

  async function submitReview() {
    if (rating < 1) return toast.error('রেটিং দিন');
    try {
      let uploaded: string[] = [];
      if (newFiles.length) {
        uploaded = await upload.mutateAsync({ files: newFiles, orderId: order.id });
      }
      const finalPhotos = [...existingPhotos, ...uploaded].slice(0, MAX_PHOTOS);
      await submit.mutateAsync({
        orderId: order.id,
        restaurantId: order.restaurant_id,
        rating,
        comment,
        photoUrls: finalPhotos,
        foodNames: pickedFoods,
        riderRating: order.rider_id ? (riderRating > 0 ? riderRating : null) : null,
        riderComment: order.rider_id ? (riderComment || null) : null,
      });
      onOpenChange(false);
    } catch (e: any) {
      toast.error(e.message || 'সমস্যা হয়েছে');
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-5 pt-4 pb-3 border-b bg-gradient-to-r from-pink-50 to-rose-50">
          <DialogTitle className="text-base">
            {existing ? '✏️ রিভিউ এডিট করুন' : '🌟 রিভিউ দিন'}
          </DialogTitle>
          <p className="text-xs text-muted-foreground">
            {order.restaurants?.name} {order.order_code ? `· ${order.order_code}` : ''}
          </p>
        </DialogHeader>

        <ScrollArea className="max-h-[60vh]">
          <div className="px-5 py-4 space-y-4">
            <div className="text-center space-y-2">
              <p className="text-sm text-muted-foreground">খাবার কেমন ছিল?</p>
              <div className="flex justify-center">
                <Stars value={rating} onChange={setRating} size="lg" />
              </div>
              <p className="text-xs text-muted-foreground">
                {['', 'খুব খারাপ', 'খারাপ', 'মোটামুটি', 'ভালো', 'অসাধারণ'][rating]}
              </p>
            </div>

            {Array.isArray(order.items) && order.items.length > 0 && (
              <div>
                <p className="text-xs font-semibold mb-2">কোন খাবারের রিভিউ?</p>
                <div className="flex flex-wrap gap-1.5">
                  {order.items.map((it, i) => {
                    const active = pickedFoods.includes(it.name);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => toggleFood(it.name)}
                        className={`text-xs px-2.5 py-1 rounded-full border transition ${
                          active
                            ? 'bg-[#D6246E] text-white border-[#D6246E]'
                            : 'bg-white text-foreground border-border hover:border-[#D6246E]/40'
                        }`}
                      >
                        {it.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <p className="text-xs font-semibold mb-1.5">আপনার মতামত</p>
              <Textarea
                rows={3}
                maxLength={500}
                placeholder="খাবার, প্যাকিং, ডেলিভারি — সব নিয়ে লিখুন..."
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <p className="text-[10px] text-muted-foreground text-right mt-0.5">
                {comment.length}/500
              </p>
            </div>

            {order.rider_id && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-amber-900">
                    🛵 রাইডারকে রেটিং দিন{(order.rider_name || order.riders?.name) ? ` (${order.rider_name || order.riders?.name})` : ''}
                  </p>
                </div>
                <div className="flex justify-center">
                  <Stars value={riderRating} onChange={setRiderRating} size="md" />
                </div>
                <Textarea
                  rows={2}
                  maxLength={300}
                  placeholder="রাইডার সম্পর্কে মন্তব্য (ঐচ্ছিক)"
                  value={riderComment}
                  onChange={(e) => setRiderComment(e.target.value)}
                  className="text-xs"
                />
              </div>
            )}



            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold">
                  📸 খাবারের ছবি ({existingPhotos.length + newFiles.length}/{MAX_PHOTOS})
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {existingPhotos.map((url, i) => (
                  <div
                    key={`e${i}`}
                    className="relative aspect-square rounded-lg overflow-hidden border bg-muted group"
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async"/>
                    <button
                      type="button"
                      onClick={() => setExistingPhotos((p) => p.filter((_, x) => x !== i))}
                      className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {newFiles.map((f, i) => (
                  <div
                    key={`n${i}`}
                    className="relative aspect-square rounded-lg overflow-hidden border bg-muted group"
                  >
                    <img
                      src={URL.createObjectURL(f)}
                      alt=""
                      className="w-full h-full object-cover"
                    loading="lazy" decoding="async"/>
                    <button
                      type="button"
                      onClick={() => setNewFiles((p) => p.filter((_, x) => x !== i))}
                      className="absolute top-1 right-1 bg-black/60 text-white rounded-full p-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {existingPhotos.length + newFiles.length < MAX_PHOTOS && (
                  <label className="aspect-square rounded-lg border-2 border-dashed border-border hover:border-[#D6246E]/60 flex flex-col items-center justify-center cursor-pointer transition text-muted-foreground hover:text-[#D6246E]">
                    <Camera className="h-5 w-5 mb-1" />
                    <span className="text-[10px]">ছবি যোগ</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        onPickFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground mt-1.5">
                সর্বোচ্চ {MAX_PHOTOS}টি · প্রতিটি 5MB পর্যন্ত
              </p>
            </div>
          </div>
        </ScrollArea>

        <DialogFooter className="px-5 py-3 border-t bg-slate-50">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submit.isPending || upload.isPending}
          >
            বাতিল
          </Button>
          <Button
            onClick={submitReview}
            disabled={submit.isPending || upload.isPending}
            className="bg-[#D6246E] hover:bg-[#b91e5d]"
          >
            {submit.isPending || upload.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> সংরক্ষণ হচ্ছে...
              </>
            ) : existing ? (
              'আপডেট করুন'
            ) : (
              'সাবমিট করুন'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
