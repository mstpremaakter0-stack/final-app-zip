import { useState } from 'react';
import { Check, ChevronsUpDown, Plus, Store } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useOwnerRestaurants, useSwitchOutlet, useCreateOutlet, useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export const OutletSwitcher = () => {
  const { data: outlets } = useOwnerRestaurants();
  const { data: active } = useOwnerRestaurant();
  const switchOutlet = useSwitchOutlet();
  const create = useCreateOutlet();
  const [open, setOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');

  if (!outlets || outlets.length === 0) return null;

  const handleCreate = async () => {
    if (!name.trim() || !slug.trim()) {
      toast({ title: 'নাম এবং slug দরকার', variant: 'destructive' });
      return;
    }
    try {
      await create.mutateAsync({ name, slug });
      toast({ title: '✅ নতুন আউটলেট তৈরি হয়েছে', description: 'রিলোড হচ্ছে...' });
      setCreateOpen(false);
      setName(''); setSlug('');
      setTimeout(() => window.location.reload(), 800);
    } catch (e: any) {
      toast({ title: 'তৈরি করা গেলো না', description: e.message, variant: 'destructive' });
    }
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs border border-border bg-background hover:bg-secondary transition-colors"
            title="আউটলেট পরিবর্তন"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Store className="w-3.5 h-3.5 shrink-0 text-primary" />
              <span className="truncate font-semibold">{active?.name || 'আউটলেট'}</span>
              {outlets.length > 1 && (
                <span className="ml-1 text-[9px] px-1 rounded bg-primary/10 text-primary font-bold">
                  {outlets.length}
                </span>
              )}
            </div>
            <ChevronsUpDown className="w-3.5 h-3.5 shrink-0 opacity-60" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-64 p-1" align="start">
          <div className="px-2 py-1.5 text-[10px] font-bold text-muted-foreground uppercase">
            আপনার আউটলেট ({outlets.length})
          </div>
          <div className="max-h-64 overflow-y-auto">
            {outlets.map((o) => (
              <button
                key={o.id}
                onClick={() => {
                  setOpen(false);
                  if (o.id !== active?.id) switchOutlet(o.id);
                }}
                className={cn(
                  'w-full flex items-center justify-between gap-2 px-2 py-2 rounded-md text-sm hover:bg-secondary text-left',
                  o.id === active?.id && 'bg-secondary'
                )}
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{o.name}</div>
                  <div className="text-[10px] text-muted-foreground truncate">/{o.slug}</div>
                </div>
                {o.id === active?.id && <Check className="w-4 h-4 text-primary shrink-0" />}
              </button>
            ))}
          </div>
          <button
            onClick={() => { setOpen(false); setCreateOpen(true); }}
            className="w-full flex items-center gap-2 px-2 py-2 rounded-md text-sm text-primary hover:bg-secondary border-t mt-1 pt-2"
          >
            <Plus className="w-4 h-4" /> নতুন আউটলেট যোগ করুন
          </button>
        </PopoverContent>
      </Popover>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>নতুন আউটলেট খুলুন</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>আউটলেটের নাম *</Label>
              <Input value={name} onChange={(e) => {
                setName(e.target.value);
                if (!slug) setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, '-'));
              }} placeholder="যেমন: Dhanmondi Branch" />
            </div>
            <div>
              <Label>URL Slug *</Label>
              <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="dhanmondi-branch" />
              <p className="text-[10px] text-muted-foreground mt-1">
                কাস্টমার দেখবে: /r/{slug || 'your-slug'}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>বাতিল</Button>
            <Button onClick={handleCreate} disabled={create.isPending}>
              {create.isPending ? 'তৈরি হচ্ছে...' : 'তৈরি করুন'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
