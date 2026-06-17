import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CheckCircle2, XCircle, Settings as SettingsIcon, MessageCircle, Wallet } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useAllPendingWaCreditRequests, useDecideWaCreditRequest } from '@/hooks/useWaCreditRequests';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';

const AdminCredits = () => {
  const qc = useQueryClient();
  const [bkashEdit, setBkashEdit] = useState('');

  const { data: settings } = useQuery({
    queryKey: ['admin-platform-settings'],
    queryFn: async () => {
      const { data } = await supabase.from('platform_settings').select('*').eq('id', 1).maybeSingle();
      return data;
    },
  });

  const { data: pending } = useQuery({
    queryKey: ['admin-pending-credits'],
    queryFn: async () => {
      const { data } = await supabase
        .from('credit_transactions')
        .select('*, restaurants(name, slug)')
        .eq('type', 'load')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      return data || [];
    },
  });

  const { data: restaurants } = useQuery({
    queryKey: ['admin-restaurants-credits'],
    queryFn: async () => {
      const { data } = await supabase
        .from('restaurants')
        .select('id, name, slug, restaurant_credits(balance, negative_limit)')
        .order('name');
      return data || [];
    },
  });

  const decide = useMutation({
    mutationFn: async ({ id, approve, note, email }: { id: string; approve: boolean; note?: string; email?: string; restaurantName?: string; amount?: number }) => {
      const { data, error } = await supabase.rpc('approve_credit_load', { _tx_id: id, _approve: approve, _note: note ?? null });
      if (error) throw error;
      const result = data as { success?: boolean; error?: string };
      if (!result?.success) throw new Error(result?.error || 'Failed');
    },
    onSuccess: async (_d, vars) => {
      toast({ title: '✅ Done' });
      qc.invalidateQueries({ queryKey: ['admin-pending-credits'] });
      qc.invalidateQueries({ queryKey: ['admin-restaurants-credits'] });
      if (vars.email && vars.email.trim()) {
        try {
          await supabase.functions.invoke('send-gmail-email', {
            body: {
              to: vars.email.trim(),
              templateKey: 'test',
              templateData: {
                subject: vars.approve ? '✅ Credit Load Approved — Flavor!' : '❌ Credit Load Rejected — Flavor!',
                body: vars.approve
                  ? `আপনার credit load request approved হয়েছে। নতুন balance আপনার Owner Dashboard এ দেখতে পারবেন।${vars.note ? `\n\nAdmin note: ${vars.note}` : ''}`
                  : `আপনার credit load request reject হয়েছে।${vars.note ? `\n\nReason: ${vars.note}` : ''}`,
              },
            },
          });
          await supabase.from('credit_transactions')
            .update({ recipient_email: vars.email.trim(), email_sent_at: new Date().toISOString() })
            .eq('id', vars.id);
          toast({ title: '📧 Email পাঠানো হয়েছে', description: vars.email });
        } catch (e: any) {
          toast({ title: 'Email send fail', description: e.message, variant: 'destructive' });
        }
      }
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'destructive' }),
  });

  const updateLimit = useMutation({
    mutationFn: async ({ restaurantId, limit }: { restaurantId: string; limit: number }) => {
      // upsert via update first (row should exist via trigger)
      const { error } = await supabase.from('restaurant_credits')
        .update({ negative_limit: limit, updated_at: new Date().toISOString() })
        .eq('restaurant_id', restaurantId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: '✅ Limit updated' });
      qc.invalidateQueries({ queryKey: ['admin-restaurants-credits'] });
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'destructive' }),
  });

  const updateBkash = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('platform_settings')
        .update({ bkash_number: bkashEdit.trim(), updated_at: new Date().toISOString() })
        .eq('id', 1);
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: '✅ bKash number updated' });
      qc.invalidateQueries({ queryKey: ['admin-platform-settings'] });
      qc.invalidateQueries({ queryKey: ['platform-settings'] });
      setBkashEdit('');
    },
    onError: (e: Error) => toast({ title: 'Error', description: e.message, variant: 'destructive' }),
  });

  return (
    <div className="p-4 md:p-6 max-w-5xl space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold mb-4">Credit Management</h2>

        <Card className="p-4 mb-4">
          <div className="flex items-center gap-2 mb-2">
            <SettingsIcon className="w-4 h-4" />
            <h3 className="font-bold">Admin bKash Number</h3>
          </div>
          <p className="text-sm text-muted-foreground mb-2">Current: <span className="font-mono font-bold">{settings?.bkash_number || '—'}</span></p>
          <div className="flex gap-2">
            <Input placeholder="01XXXXXXXXX" value={bkashEdit} onChange={(e) => setBkashEdit(e.target.value)} />
            <Button onClick={() => updateBkash.mutate()} disabled={!bkashEdit || updateBkash.isPending}>Update</Button>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <h3 className="font-bold mb-3">Pending Load Requests ({pending?.length ?? 0})</h3>
        {!pending?.length ? (
          <AdminEmptyState
            icon={Wallet}
            title="কোনো Pending Request নেই"
            description="Restaurant owner রা credit load request পাঠালে এখানে দেখা যাবে। Approve বা Reject করতে পারবেন।"
            colorClass="text-emerald-600"
            bgClass="bg-emerald-500/10"
            className="py-8"
          />
        ) : (
          <div className="space-y-2">
            {pending.map((t: any) => (
              <PendingCreditRow key={t.id} tx={t} onDecide={(args) => decide.mutate(args)} />
            ))}
          </div>
        )}
      </Card>

      <WaCreditRequestsSection />


      <Card className="p-4">
        <h3 className="font-bold mb-3">Restaurants — Negative Limits</h3>
        <div className="space-y-2">
          {restaurants?.map((r: any) => {
            const cr = Array.isArray(r.restaurant_credits) ? r.restaurant_credits[0] : r.restaurant_credits;
            return <RestRow key={r.id} restaurant={r} credit={cr} onSave={(limit) => updateLimit.mutate({ restaurantId: r.id, limit })} />;
          })}
        </div>
      </Card>
    </div>
  );
};

const RestRow = ({ restaurant, credit, onSave }: { restaurant: any; credit: any; onSave: (n: number) => void }) => {
  const [val, setVal] = useState(String(credit?.negative_limit ?? 0));
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2 last:border-0">
      <div className="text-sm">
        <p className="font-bold">{restaurant.name}</p>
        <p className="text-muted-foreground">Balance: <span className={Number(credit?.balance ?? 0) < 0 ? 'text-destructive font-bold' : 'font-bold'}>৳{Number(credit?.balance ?? 0).toFixed(2)}</span></p>
      </div>
      <div className="flex items-center gap-2">
        <Label className="text-xs">Neg limit ৳</Label>
        <Input type="number" value={val} onChange={(e) => setVal(e.target.value)} className="w-24" />
        <Button size="sm" variant="outline" onClick={() => onSave(Number(val) || 0)}>Save</Button>
      </div>
    </div>
  );
};

const WaCreditRequestsSection = () => {
  const { data: requests = [] } = useAllPendingWaCreditRequests();
  const decide = useDecideWaCreditRequest();
  const [noteFor, setNoteFor] = useState<Record<string, string>>({});

  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <MessageCircle className="w-5 h-5 text-primary" />
        <h3 className="font-bold">Pending WhatsApp Credit Requests ({requests.length})</h3>
      </div>
      {requests.length === 0 ? (
        <p className="text-sm text-muted-foreground">No pending WhatsApp credit requests.</p>
      ) : (
        <div className="space-y-2">
          {requests.map((r) => (
            <div key={r.id} className="border border-border rounded-lg p-3 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="text-sm">
                  <p className="font-bold">{r.restaurants?.name}</p>
                  <p className="text-muted-foreground">+{r.credits_amount} credits · ৳{r.bdt_amount}</p>
                  <p className="text-xs text-muted-foreground">From {r.bkash_number || '—'} · trx <span className="font-mono">{r.bkash_trx_id || '—'}</span></p>
                  <p className="text-[11px] text-muted-foreground">{new Date(r.created_at).toLocaleString()}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => decide.mutate({ id: r.id, approve: true, note: noteFor[r.id] })}>
                    <CheckCircle2 className="w-4 h-4 mr-1" /> Approve & Add
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => decide.mutate({ id: r.id, approve: false, note: noteFor[r.id] })}>
                    <XCircle className="w-4 h-4 mr-1" /> Reject
                  </Button>
                </div>
              </div>
              <Input
                placeholder="Optional note (visible only here)"
                value={noteFor[r.id] || ''}
                onChange={(e) => setNoteFor({ ...noteFor, [r.id]: e.target.value })}
                className="text-xs"
              />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

const PendingCreditRow = ({ tx, onDecide }: { tx: any; onDecide: (args: { id: string; approve: boolean; note?: string; email?: string }) => void }) => {
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  return (
    <div className="border border-border rounded-lg p-3 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="text-sm">
          <p className="font-bold">{tx.restaurants?.name}</p>
          <p className="text-muted-foreground">৳{Number(tx.amount).toFixed(2)} · from {tx.bkash_number} · trx {tx.bkash_trx_id}</p>
          <p className="text-[11px] text-muted-foreground">{new Date(tx.created_at).toLocaleString()}</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => onDecide({ id: tx.id, approve: true, note: note.trim() || undefined, email: email.trim() || undefined })}>
            <CheckCircle2 className="w-4 h-4 mr-1" /> Approve
          </Button>
          <Button size="sm" variant="destructive" onClick={() => onDecide({ id: tx.id, approve: false, note: note.trim() || undefined, email: email.trim() || undefined })}>
            <XCircle className="w-4 h-4 mr-1" /> Reject
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <Input
          type="email"
          placeholder="Owner email (optional — notify by email)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="text-xs"
        />
        <Input
          placeholder="Admin note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="text-xs"
        />
      </div>
    </div>
  );
};

export default AdminCredits;
