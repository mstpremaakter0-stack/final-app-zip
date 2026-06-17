import { Sparkles, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { UpsellSuggestion } from '@/hooks/useUpsellRules';

interface Props {
  open: boolean;
  suggestions: UpsellSuggestion[];
  brandColor?: string;
  onAdd: (s: UpsellSuggestion) => void;
  onSkip: () => void;
}

export const UpsellModal = ({ open, suggestions, brandColor = '#D6246E', onAdd, onSkip }: Props) => {
  if (!suggestions.length) return null;
  const top = suggestions.slice(0, 3);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onSkip()}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="p-5 pb-2">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="w-5 h-5" style={{ color: brandColor }} />
            Aro kichu add korben?
          </DialogTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Apnar order er sathe ei item gulo perfect match!
          </p>
        </DialogHeader>

        <div className="px-5 pb-3 space-y-3 max-h-[55vh] overflow-y-auto">
          {top.map((s) => {
            const saving = s.original_price - s.final_price;
            return (
              <div key={s.suggested_item_id} className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card">
                {s.image ? (
                  <img src={s.image} alt={s.name} className="w-16 h-16 rounded-lg object-cover" loading="lazy" decoding="async"/>
                ) : (
                  <div className="w-16 h-16 rounded-lg bg-muted" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm truncate">{s.name}</p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    With <span className="font-medium">{s.trigger_name}</span>
                  </p>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="font-bold text-sm" style={{ color: brandColor }}>৳{Number(s.final_price).toFixed(2)}</span>
                    {saving > 0 && (
                      <>
                        <span className="text-[11px] line-through text-muted-foreground">৳{Number(s.original_price).toFixed(2)}</span>
                        <span className="text-[10px] font-bold text-green-600">Save ৳{saving.toFixed(2)}</span>
                      </>
                    )}
                  </div>
                </div>
                <Button
                  size="sm"
                  className="rounded-full text-white shrink-0"
                  style={{ backgroundColor: brandColor }}
                  onClick={() => onAdd(s)}
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  ৳{Number(s.final_price).toFixed(0)}
                </Button>
              </div>
            );
          })}
        </div>

        <div className="p-4 border-t border-border bg-muted/30">
          <Button variant="ghost" className="w-full" onClick={onSkip}>
            <X className="w-4 h-4 mr-1" /> Skip — Place Order
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
