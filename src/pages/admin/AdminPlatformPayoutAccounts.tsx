import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Pencil, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import {
  usePlatformPayoutAccounts, useUpsertPlatformPayoutAccount, useDeletePlatformPayoutAccount,
  type PlatformPayoutAccount, type PayoutMethod, methodLabel,
} from '@/hooks/usePayoutAccounts';
import { useIsSuperAdmin } from '@/hooks/useIsSuperAdmin';

const empty = { method: 'bkash' as PayoutMethod, account_name: '', account_number: '', branch: '', instructions: '', is_active: true, sort_order: 0 };

export default function AdminPlatformPayoutAccounts() {
  const { data: isSuper } = useIsSuperAdmin();
  const { data: list = [], isLoading } = usePlatformPayoutAccounts({ activeOnly: false });
  const upsert = useUpsertPlatformPayoutAccount();
  const del = useDeletePlatformPayoutAccount();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<PlatformPayoutAccount> | null>(null);

  const startNew = () => { setEditing({ ...empty }); setOpen(true); };
  const startEdit = (a: PlatformPayoutAccount) => { setEditing({ ...a }); setOpen(true); };

  const save = async () => {
    if (!editing) return;
    if (!editing.account_name?.trim() || !editing.account_number?.trim()) return toast.error('সব ঘর পূরণ করুন');
    try {
      await upsert.mutateAsync(editing as any);
      toast.success('Saved');
      setOpen(false); setEditing(null);
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2"><Wallet className="w-6 h-6" /> Master Payout Accounts</h1>
          <p className="text-sm text-muted-foreground mt-1">Owner / Entry / Rider এই account-এ টাকা পাঠাবে। শুধু super admin add/edit করতে পারবে।</p>
        </div>
        {isSuper && <Button onClick={startNew}><Plus className="w-4 h-4 mr-1" /> Add Account</Button>}
      </div>

      {!isSuper && (
        <Card className="p-4 text-sm text-amber-700 bg-amber-50 border-amber-200">শুধু super admin এখানে পরিবর্তন করতে পারবে।</Card>
      )}

      {isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}

      <div className="grid gap-2">
        {list.map((a) => (
          <Card key={a.id} className={`p-3 flex items-center gap-3 ${!a.is_active ? 'opacity-60' : ''}`}>
            <Badge variant="outline" className="uppercase">{methodLabel(a.method)}</Badge>
            <div className="flex-1 min-w-0">
              <div className="font-mono font-bold">{a.account_number}</div>
              <div className="text-xs text-muted-foreground truncate">
                {a.account_name}{a.branch ? ` · ${a.branch}` : ''}{a.instructions ? ` · ${a.instructions}` : ''}
              </div>
            </div>
            {!a.is_active && <Badge variant="destructive">Disabled</Badge>}
            {isSuper && (
              <div className="flex items-center gap-1">
                <Button size="sm" variant="outline" onClick={() => startEdit(a)}><Pencil className="w-3.5 h-3.5" /></Button>
                <Button size="sm" variant="ghost" onClick={() => { if (confirm('Delete?')) del.mutate(a.id); }}>
                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                </Button>
              </div>
            )}
          </Card>
        ))}
        {!isLoading && list.length === 0 && (
          <Card className="p-6 text-center text-sm text-muted-foreground">কোনো account নেই।</Card>
        )}
      </div>

      <Dialog open={open} onOpenChange={(o) => { if (!o) setEditing(null); setOpen(o); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editing?.id ? 'Edit' : 'New'} Payout Account</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <Label className="text-xs">পদ্ধতি</Label>
                <RadioGroup value={editing.method} onValueChange={(v: any) => setEditing({ ...editing, method: v })} className="grid grid-cols-4 gap-2 mt-1">
                  {(['bkash','nagad','upay','bank'] as PayoutMethod[]).map((m) => (
                    <label key={m} className="flex items-center gap-1 border rounded-lg px-2 py-1.5 cursor-pointer text-xs">
                      <RadioGroupItem value={m} /> {methodLabel(m)}
                    </label>
                  ))}
                </RadioGroup>
              </div>
              <div>
                <Label className="text-xs">নামধারী</Label>
                <Input value={editing.account_name || ''} onChange={(e) => setEditing({ ...editing, account_name: e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">{editing.method === 'bank' ? 'অ্যাকাউন্ট নম্বর' : 'মোবাইল নম্বর'}</Label>
                <Input value={editing.account_number || ''} onChange={(e) => setEditing({ ...editing, account_number: e.target.value })} />
              </div>
              {editing.method === 'bank' && (
                <div>
                  <Label className="text-xs">ব্যাংক / ব্রাঞ্চ</Label>
                  <Input value={editing.branch || ''} onChange={(e) => setEditing({ ...editing, branch: e.target.value })} />
                </div>
              )}
              <div>
                <Label className="text-xs">নির্দেশনা (ঐচ্ছিক)</Label>
                <Textarea rows={2} value={editing.instructions || ''} onChange={(e) => setEditing({ ...editing, instructions: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Sort order</Label>
                  <Input type="number" value={editing.sort_order ?? 0} onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })} />
                </div>
                <label className="flex items-center gap-2 text-xs mt-6">
                  <Switch checked={editing.is_active ?? true} onCheckedChange={(v) => setEditing({ ...editing, is_active: v })} />
                  Active
                </label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={upsert.isPending}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
