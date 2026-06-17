import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { usePlatformPayoutAccounts, methodLabel } from '@/hooks/usePayoutAccounts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { Loader2, Bike, AlertTriangle, Minus, Plus, Wallet, Copy } from 'lucide-react';

interface Rider {
  id: string;
  name: string;
  phone: string;
  wallet_balance: number;
  is_online: boolean;
  verification_status: string;
}

function RiderList({
  riders,
  isLoading,
  selected,
  onSelect,
}: {
  riders: Rider[];
  isLoading: boolean;
  selected: Rider | null;
  onSelect: (r: Rider) => void;
}) {
  if (isLoading) return <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  if (riders.length === 0) return <Card><CardContent className="p-6 text-center text-muted-foreground">কোনো approved rider নেই</CardContent></Card>;
  return (
    <div className="space-y-2">
      <Label>Rider সিলেক্ট করুন</Label>
      <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
        {riders.map((r) => (
          <div
            key={r.id}
            onClick={() => onSelect(r)}
            className={`cursor-pointer border rounded-lg p-3 flex items-center justify-between transition-colors ${
              selected?.id === r.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
            }`}
          >
            <div>
              <div className="font-semibold text-sm">{r.name}</div>
              <div className="text-xs text-muted-foreground">{r.phone}</div>
            </div>
            <div className="text-right">
              <div className="text-sm font-bold">৳{Number(r.wallet_balance).toFixed(0)}</div>
              <Badge variant={r.is_online ? 'default' : 'secondary'} className="text-[10px]">
                {r.is_online ? '🟢 Online' : '⚫ Offline'}
              </Badge>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function RiderChargeDeduction() {
  const qc = useQueryClient();

  const [deductRider, setDeductRider] = useState<Rider | null>(null);
  const [deductAmt, setDeductAmt] = useState('');
  const [deductReason, setDeductReason] = useState('');
  const [deductSaving, setDeductSaving] = useState(false);

  const [loadRider, setLoadRider] = useState<Rider | null>(null);
  const [loadAmt, setLoadAmt] = useState('');
  const [loadNote, setLoadNote] = useState('');
  const [loadSaving, setLoadSaving] = useState(false);

  const { data: riders = [], isLoading } = useQuery({
    queryKey: ['owner-rider-charge-list'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('riders' as any)
        .select('id, name, phone, wallet_balance, is_online, verification_status')
        .eq('verification_status', 'approved')
        .eq('is_active', true)
        .order('name');
      if (error) throw error;
      return (data || []) as Rider[];
    },
  });

  const { data: payoutAccounts = [] } = usePlatformPayoutAccounts({ activeOnly: true });

  const handleDeduct = async () => {
    if (!deductRider) return toast.error('Rider সিলেক্ট করুন');
    const amt = Number(deductAmt);
    if (!amt || amt <= 0) return toast.error('সঠিক পরিমাণ দিন');
    if (!deductReason.trim()) return toast.error('কারণ লিখুন');
    if (amt > Number(deductRider.wallet_balance)) return toast.error('Rider এর balance এর চেয়ে বেশি কাটা যাবে না');

    setDeductSaving(true);
    const newBalance = Number(deductRider.wallet_balance) - amt;
    const { error } = await supabase
      .from('riders' as any)
      .update({ wallet_balance: newBalance } as any)
      .eq('id', deductRider.id);
    setDeductSaving(false);

    if (error) return toast.error('ব্যর্থ: ' + error.message);
    toast.success(`✅ ৳${amt} কাটা হয়েছে — ${deductRider.name}`);
    setDeductRider(null); setDeductAmt(''); setDeductReason('');
    qc.invalidateQueries({ queryKey: ['owner-rider-charge-list'] });
  };

  const handleLoad = async () => {
    if (!loadRider) return toast.error('Rider সিলেক্ট করুন');
    const amt = Number(loadAmt);
    if (!amt || amt <= 0) return toast.error('সঠিক পরিমাণ দিন');

    setLoadSaving(true);
    const newBalance = Number(loadRider.wallet_balance) + amt;
    const { error } = await supabase
      .from('riders' as any)
      .update({ wallet_balance: newBalance } as any)
      .eq('id', loadRider.id);
    setLoadSaving(false);

    if (error) return toast.error('ব্যর্থ: ' + error.message);
    toast.success(`✅ ৳${amt} load হয়েছে — ${loadRider.name}`);
    setLoadRider(null); setLoadAmt(''); setLoadNote('');
    qc.invalidateQueries({ queryKey: ['owner-rider-charge-list'] });
  };

  return (
    <div className="p-4 max-w-xl mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <Bike className="w-5 h-5 text-primary" />
        <h1 className="text-xl font-bold">Rider Wallet ম্যানেজমেন্ট</h1>
      </div>

      <Tabs defaultValue="deduct">
        <TabsList className="w-full">
          <TabsTrigger value="deduct" className="flex-1">💸 Charge কাটো</TabsTrigger>
          <TabsTrigger value="load" className="flex-1">➕ Wallet Load</TabsTrigger>
        </TabsList>

        {/* ===== DEDUCT TAB ===== */}
        <TabsContent value="deduct" className="space-y-4 mt-4">
          <p className="text-sm text-muted-foreground">Rider এর wallet থেকে charge/penalty কাটুন।</p>

          <RiderList riders={riders} isLoading={isLoading} selected={deductRider} onSelect={setDeductRider} />

          {deductRider && (
            <Card className="border-destructive/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-destructive" />
                  {deductRider.name} — Balance: ৳{Number(deductRider.wallet_balance).toFixed(0)}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label>কাটার পরিমাণ (৳)</Label>
                  <Input type="number" placeholder="০" value={deductAmt} onChange={(e) => setDeductAmt(e.target.value)} min={1} max={Number(deductRider.wallet_balance)} />
                </div>
                <div>
                  <Label>কারণ</Label>
                  <Input placeholder="যেমন: damage, late delivery penalty..." value={deductReason} onChange={(e) => setDeductReason(e.target.value)} />
                </div>
                <div className="flex gap-2">
                  <Button variant="destructive" className="flex-1" onClick={handleDeduct} disabled={deductSaving}>
                    {deductSaving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Minus className="w-4 h-4 mr-1" />}
                    ৳{deductAmt || '০'} কাটো
                  </Button>
                  <Button variant="outline" onClick={() => { setDeductRider(null); setDeductAmt(''); setDeductReason(''); }}>বাতিল</Button>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* ===== LOAD TAB ===== */}
        <TabsContent value="load" className="space-y-4 mt-4">
          <p className="text-sm text-muted-foreground">Rider এর wallet এ টাকা যোগ করুন। নিচে পেমেন্ট করার account দেখুন।</p>

          {/* Payout Accounts — show where rider should send money */}
          {payoutAccounts.length > 0 && (
            <Card className="border-primary/20 bg-primary/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-primary" /> পেমেন্ট পাঠানোর Account
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {payoutAccounts.map((a) => (
                  <div key={a.id} className="flex items-center gap-3 border rounded-lg p-2.5 bg-background">
                    <Badge variant="outline" className="uppercase text-xs shrink-0">{methodLabel(a.method)}</Badge>
                    <div className="flex-1 min-w-0">
                      <div className="font-mono font-bold text-sm">{a.account_number}</div>
                      <div className="text-xs text-muted-foreground truncate">{a.account_name}{a.branch ? ` · ${a.branch}` : ''}</div>
                      {a.instructions && <div className="text-xs text-primary mt-0.5">{a.instructions}</div>}
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 shrink-0"
                      onClick={() => { navigator.clipboard.writeText(a.account_number); toast.success('কপি হয়েছে!'); }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <RiderList riders={riders} isLoading={isLoading} selected={loadRider} onSelect={setLoadRider} />

          {loadRider && (
            <Card className="border-green-500/30">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Plus className="w-4 h-4 text-green-600" />
                  {loadRider.name} — Balance: ৳{Number(loadRider.wallet_balance).toFixed(0)}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label>Load পরিমাণ (৳)</Label>
                  <Input type="number" placeholder="০" value={loadAmt} onChange={(e) => setLoadAmt(e.target.value)} min={1} />
                </div>
                <div>
                  <Label>নোট (ঐচ্ছিক)</Label>
                  <Input placeholder="যেমন: salary, bonus..." value={loadNote} onChange={(e) => setLoadNote(e.target.value)} />
                </div>
                <div className="flex gap-2">
                  <Button className="flex-1 bg-green-600 hover:bg-green-700" onClick={handleLoad} disabled={loadSaving}>
                    {loadSaving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Plus className="w-4 h-4 mr-1" />}
                    ৳{loadAmt || '০'} Load করো
                  </Button>
                  <Button variant="outline" onClick={() => { setLoadRider(null); setLoadAmt(''); setLoadNote(''); }}>বাতিল</Button>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
