import { useState } from 'react';
import { useMemberOffersAdmin, useUpsertMemberOffer, useDeleteMemberOffer } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus, Trash2, Pencil, Loader2 } from 'lucide-react';

const empty = { title: '', description: '', discount_percent: 10, min_order: 0, active: true, image_url: '' };

export default function AdminMemberOffers() {
  const { data, isLoading } = useMemberOffersAdmin();
  const upsert = useUpsertMemberOffer();
  const del = useDeleteMemberOffer();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>(empty);

  const openNew = () => { setForm(empty); setOpen(true); };
  const openEdit = (o: any) => { setForm(o); setOpen(true); };
  const save = () => { upsert.mutate(form, { onSuccess: () => setOpen(false) }); };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">⭐ মেম্বার অফার</h1>
        <Button onClick={openNew}><Plus className="w-4 h-4 mr-1" />নতুন</Button>
      </div>
      {isLoading && <Loader2 className="w-6 h-6 animate-spin" />}
      {data?.length === 0 && <p className="text-sm text-muted-foreground">কোন অফার নেই</p>}
      {data?.map((o: any) => (
        <Card key={o.id} className="p-4 flex items-center gap-3">
          {o.image_url && <img src={o.image_url} alt="" className="w-16 h-16 object-cover rounded" loading="lazy" decoding="async"/>}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-bold">{o.title}</p>
              {!o.active && <span className="text-xs px-2 py-0.5 bg-gray-200 rounded">নিষ্ক্রিয়</span>}
            </div>
            <p className="text-xs text-muted-foreground">{o.discount_percent}% off · min ৳{o.min_order}</p>
            {o.description && <p className="text-xs mt-1">{o.description}</p>}
          </div>
          <Button size="sm" variant="ghost" onClick={() => openEdit(o)}><Pencil className="w-4 h-4" /></Button>
          <Button size="sm" variant="ghost" onClick={() => confirm('Delete?') && del.mutate(o.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
        </Card>
      ))}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{form.id ? 'অফার এডিট' : 'নতুন অফার'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div><label className="text-xs">শিরোনাম</label><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div><label className="text-xs">বিবরণ</label><Textarea value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-xs">Discount %</label><Input type="number" value={form.discount_percent} onChange={(e) => setForm({ ...form, discount_percent: +e.target.value })} /></div>
              <div><label className="text-xs">Min order ৳</label><Input type="number" value={form.min_order} onChange={(e) => setForm({ ...form, min_order: +e.target.value })} /></div>
            </div>
            <div><label className="text-xs">Image URL</label><Input value={form.image_url || ''} onChange={(e) => setForm({ ...form, image_url: e.target.value })} /></div>
            <div className="flex items-center justify-between">
              <span className="text-sm">সক্রিয়</span>
              <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
            </div>
            <Button onClick={save} disabled={upsert.isPending} className="w-full">
              {upsert.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}সংরক্ষণ
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
