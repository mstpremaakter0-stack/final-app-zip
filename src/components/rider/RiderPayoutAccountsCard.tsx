import { useState } from 'react';
import { useRiderPayoutAccounts, useUpsertRiderPayoutAccount, useDeleteRiderPayoutAccount, methodLabel, type PayoutMethod } from '@/hooks/usePayoutAccounts';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, Trash2, Star } from 'lucide-react';
import { toast } from 'sonner';

export default function RiderPayoutAccountsCard({ riderId }: { riderId: string }) {
  const { data: accs = [], isLoading } = useRiderPayoutAccounts(riderId);
  const upsert = useUpsertRiderPayoutAccount();
  const del = useDeleteRiderPayoutAccount();
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<PayoutMethod>('bkash');
  const [name, setName] = useState('');
  const [num, setNum] = useState('');
  const [branch, setBranch] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  const save = async () => {
    if (!name.trim() || !num.trim()) return toast.error('সব ঘর পূরণ করুন');
    try {
      await upsert.mutateAsync({
        rider_id: riderId, method,
        account_name: name.trim(), account_number: num.trim(),
        branch: method === 'bank' ? branch.trim() || null : null,
        is_default: isDefault || accs.length === 0,
      });
      toast.success('Account সেভ হয়েছে');
      setOpen(false); setName(''); setNum(''); setBranch(''); setIsDefault(false); setMethod('bkash');
    } catch (e: any) { toast.error(e.message); }
  };

  const setDefault = async (a: any) => {
    try {
      await upsert.mutateAsync({ ...a, is_default: true });
      toast.success('Default সেট হয়েছে');
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-bold text-sm">আমার Payout Accounts</div>
          <div className="text-[11px] text-muted-foreground">আপনার bKash / Nagad / Upay / Bank নম্বর — টাকা এখানে পাবেন</div>
        </div>
        <Button size="sm" onClick={() => setOpen(true)} className="bg-[#D6246E] hover:bg-[#a01854]">
          <Plus className="w-4 h-4 mr-1" /> Add
        </Button>
      </div>

      {isLoading && <div className="text-xs text-muted-foreground">Loading...</div>}
      {!isLoading && accs.length === 0 && (
        <div className="text-xs text-center py-4 text-muted-foreground">এখনো কোনো নম্বর যোগ করেননি</div>
      )}

      <div className="space-y-2">
        {accs.map((a) => (
          <div key={a.id} className={`rounded-xl border p-3 flex items-center gap-3 ${a.is_default ? 'border-[#D6246E] bg-rose-50' : 'border-zinc-200'}`}>
            <Badge variant="outline" className="capitalize">{methodLabel(a.method)}</Badge>
            <div className="flex-1 min-w-0">
              <div className="font-mono font-bold text-sm">{a.account_number}</div>
              <div className="text-[11px] text-muted-foreground truncate">{a.account_name}{a.branch ? ` · ${a.branch}` : ''}</div>
            </div>
            {a.is_default ? (
              <Badge className="bg-[#D6246E]"><Star className="w-3 h-3 mr-1" />Default</Badge>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setDefault(a)}>Default করুন</Button>
            )}
            <button onClick={() => { if (confirm('মুছে ফেলবেন?')) del.mutate({ id: a.id, rider_id: riderId }); }} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Payout Account যোগ করুন</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">পদ্ধতি</Label>
              <RadioGroup value={method} onValueChange={(v: any) => setMethod(v)} className="grid grid-cols-4 gap-2 mt-1">
                {(['bkash','nagad','upay','bank'] as PayoutMethod[]).map((m) => (
                  <label key={m} className="flex items-center gap-1 border rounded-lg px-2 py-1.5 cursor-pointer text-xs">
                    <RadioGroupItem value={m} /> {methodLabel(m)}
                  </label>
                ))}
              </RadioGroup>
            </div>
            <div>
              <Label className="text-xs">নামধারী</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="অ্যাকাউন্ট হোল্ডারের নাম" />
            </div>
            <div>
              <Label className="text-xs">{method === 'bank' ? 'অ্যাকাউন্ট নম্বর' : 'মোবাইল নম্বর'}</Label>
              <Input value={num} onChange={(e) => setNum(e.target.value)} placeholder={method === 'bank' ? '1234567890' : '01XXXXXXXXX'} />
            </div>
            {method === 'bank' && (
              <div>
                <Label className="text-xs">ব্যাংক / ব্রাঞ্চ</Label>
                <Input value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="যেমন: DBBL, Mirpur" />
              </div>
            )}
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
              Default account হিসেবে সেট করুন
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={upsert.isPending} className="bg-[#D6246E] hover:bg-[#a01854]">Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
