import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { signProofUrl } from '@/hooks/usePayoutAccounts';
import { Store, Image as ImageIcon } from 'lucide-react';

export default function AdminOwnerSettlements() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [editing, setEditing] = useState<any>(null);
  const [adminNote, setAdminNote] = useState('');
  const [proofUrl, setProofUrl] = useState<string | null>(null);

  const { data: rows = [] } = useQuery({
    queryKey: ['admin-owner-settlements', filter],
    queryFn: async () => {
      let q = supabase
        .from('owner_settlement_requests')
        .select('*, restaurants(name)')
        .order('requested_at', { ascending: false });
      if (filter === 'pending') q = q.eq('status', 'pending');
      const { data } = await q.limit(100);
      // Enrich owner display name from profiles
      const ownerIds = [...new Set((data || []).map((r: any) => r.owner_id))];
      if (ownerIds.length) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', ownerIds as string[]);
        const map = new Map((profs || []).map((p: any) => [p.id, p]));
        return (data || []).map((r: any) => ({ ...r, _owner: map.get(r.owner_id) }));
      }
      return data || [];
    },
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (editing?.proof_image_url) {
      signProofUrl(editing.proof_image_url).then(setProofUrl);
    } else setProofUrl(null);
  }, [editing]);

  const setStatus = async (status: 'approved' | 'rejected' | 'completed') => {
    if (!editing) return;
    const { error } = await supabase
      .from('owner_settlement_requests')
      .update({
        status,
        admin_note: adminNote.trim() || null,
        resolved_at: new Date().toISOString(),
      })
      .eq('id', editing.id);
    if (error) return toast.error(error.message);
    toast.success('✅ Updated');
    setEditing(null); setAdminNote('');
    qc.invalidateQueries({ queryKey: ['admin-owner-settlements'] });
  };

  return (
    <div className="p-4 max-w-5xl mx-auto space-y-4">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <Store className="w-6 h-6 text-primary" /> Owner COD Settlements
      </h1>
      <div className="flex gap-2">
        <Button size="sm" variant={filter === 'pending' ? 'default' : 'outline'} onClick={() => setFilter('pending')}>Pending</Button>
        <Button size="sm" variant={filter === 'all' ? 'default' : 'outline'} onClick={() => setFilter('all')}>All</Button>
      </div>

      {rows.length === 0 && (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">কোনো request নেই</CardContent></Card>
      )}

      {rows.map((r: any) => (
        <Card key={r.id} className="border-l-4 border-l-emerald-500">
          <CardContent className="p-4 flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">OWNER PAYOUT</span>
                <span className="font-semibold text-sm">{r._owner?.full_name || 'Owner'}</span>
              </div>
              {r.restaurants?.name && (
                <div className="text-xs text-muted-foreground">🏪 {r.restaurants.name}</div>
              )}
              <div className="text-2xl font-black text-primary">৳{Number(r.amount).toFixed(0)}</div>
              <div className="text-xs text-muted-foreground capitalize">{r.method}{r.account_info ? ` · ${r.account_info}` : ''}</div>
              {r.owner_note && <div className="text-xs italic mt-1">"{r.owner_note}"</div>}
              <div className="text-[11px] text-muted-foreground mt-1">{new Date(r.requested_at).toLocaleString('bn-BD')}</div>
              {r.admin_note && <div className="text-xs text-blue-700 italic mt-1">Admin: {r.admin_note}</div>}
            </div>
            <div className="flex flex-col items-end gap-2">
              <Badge variant={r.status === 'completed' ? 'default' : r.status === 'rejected' ? 'destructive' : 'secondary'}>{r.status}</Badge>
              {r.status === 'pending' && (
                <Button size="sm" onClick={() => { setEditing(r); setAdminNote(''); }}>Process</Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Process Owner Settlement</DialogTitle></DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div className="text-sm">
                <strong>{editing._owner?.full_name}</strong> · ৳{Number(editing.amount).toFixed(0)} · {editing.method}
              </div>
              {editing.restaurants?.name && (
                <div className="text-xs text-muted-foreground">🏪 {editing.restaurants.name}</div>
              )}
              <div className="text-xs bg-zinc-50 rounded-lg p-2">
                <span className="text-zinc-500">পাঠাবেন:</span> <span className="font-mono font-semibold">{editing.account_info}</span>
              </div>
              {proofUrl && (
                <a href={proofUrl} target="_blank" rel="noreferrer" className="block">
                  <div className="text-[11px] text-muted-foreground flex items-center gap-1 mb-1"><ImageIcon className="w-3 h-3" /> Payment proof</div>
                  <img src={proofUrl} alt="proof" className="max-h-48 rounded-lg border" />
                </a>
              )}
              <div>
                <Label className="text-xs">Admin Note</Label>
                <Textarea value={adminNote} onChange={(e) => setAdminNote(e.target.value)} rows={2} maxLength={300} />
              </div>
              <p className="text-[11px] text-muted-foreground">
                "Completed" দিলে owner-এর available balance থেকে এই amount বাদ হবে।
              </p>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="destructive" onClick={() => setStatus('rejected')}>Reject</Button>
            <Button variant="outline" onClick={() => setStatus('approved')}>Approve</Button>
            <Button onClick={() => setStatus('completed')} className="bg-green-600 hover:bg-green-700">Completed</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
