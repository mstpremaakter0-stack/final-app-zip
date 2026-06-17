import { useState, useMemo } from 'react';
import { useTrustMonitor, useToggleSuspension, useComplaints, useAddComplaint, useResolveComplaint } from '@/hooks/usePhase4Admin';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { ShieldAlert, ShieldCheck, Ban, RotateCcw, MessageSquarePlus, Check } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

function scoreColor(s: number) {
  if (s >= 70) return 'text-emerald-500';
  if (s >= 50) return 'text-amber-500';
  return 'text-destructive';
}

export default function AdminTrustMonitor() {
  const { data: users = [], isLoading } = useTrustMonitor();
  const toggle = useToggleSuspension();
  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<any | null>(null);
  const [complaintOpen, setComplaintOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u: any) => (u.name || '').toLowerCase().includes(q) || (u.phone || '').includes(q));
  }, [users, search]);

  const doToggle = async (u: any) => {
    try {
      await toggle.mutateAsync({ id: u.id, suspend: !u.is_suspended });
      toast.success(u.is_suspended ? 'Restored' : 'Suspended');
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2"><ShieldAlert className="h-6 w-6" /> Trust Monitor</h1>
        <p className="text-sm text-muted-foreground mt-1">Entry user-দের trust score দেখুন। Score &lt; 30 হলে auto-suspend হয়।</p>
      </div>

      <Input
        placeholder="Search name or phone..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-sm"
      />

      {isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}
      {!isLoading && filtered.length === 0 && (
        <Card><CardContent className="p-8 text-center text-muted-foreground">No users found.</CardContent></Card>
      )}

      <div className="grid gap-2">
        {filtered.map((u: any) => (
          <Card key={u.id}>
            <CardContent className="p-3 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`text-2xl font-extrabold ${scoreColor(u.trust_score ?? 100)} w-14 text-center`}>
                  {u.trust_score ?? 100}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold truncate flex items-center gap-2">
                    {u.name || 'Unnamed'}
                    {u.is_suspended && <Badge variant="destructive" className="text-[10px]">SUSPENDED</Badge>}
                    {u.verification_status === 'verified' && <Badge variant="secondary" className="text-[10px]">verified</Badge>}
                  </div>
                  <div className="text-xs text-muted-foreground">{u.phone} · Wallet ৳{Number(u.wallet_balance || 0).toFixed(0)}</div>
                  {u.suspension_reason && <div className="text-xs text-destructive mt-0.5">{u.suspension_reason}</div>}
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => { setSelectedUser(u); setComplaintOpen(false); }}>
                  View
                </Button>
                <Button size="sm" variant="outline" onClick={() => { setSelectedUser(u); setComplaintOpen(true); }}>
                  <MessageSquarePlus className="h-3.5 w-3.5 mr-1" /> Complaint
                </Button>
                <Button
                  size="sm"
                  variant={u.is_suspended ? 'default' : 'destructive'}
                  onClick={() => doToggle(u)}
                  disabled={toggle.isPending}
                >
                  {u.is_suspended ? <><RotateCcw className="h-3.5 w-3.5 mr-1" /> Restore</> : <><Ban className="h-3.5 w-3.5 mr-1" /> Suspend</>}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <UserDetailDialog
        user={selectedUser}
        complaintMode={complaintOpen}
        onClose={() => { setSelectedUser(null); setComplaintOpen(false); }}
      />
    </div>
  );
}

function UserDetailDialog({ user, complaintMode, onClose }: { user: any | null; complaintMode: boolean; onClose: () => void }) {
  const { data: complaints = [], isLoading } = useComplaints(user?.id);
  const add = useAddComplaint();
  const resolve = useResolveComplaint();
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high'>('medium');
  const [reason, setReason] = useState('');

  const submit = async () => {
    if (!user || !reason.trim()) { toast.error('Reason লাগবে'); return; }
    try {
      await add.mutateAsync({ entry_user_id: user.id, severity, reason: reason.trim() });
      setReason(''); setSeverity('medium');
      toast.success('Complaint logged');
    } catch (e: any) { toast.error(e.message); }
  };

  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{user?.name} — Complaints & Activity</DialogTitle>
        </DialogHeader>

        {complaintMode && (
          <Card>
            <CardHeader><CardTitle className="text-base">Add Complaint</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Select value={severity} onValueChange={(v) => setSeverity(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
              <Textarea placeholder="Reason..." value={reason} onChange={(e) => setReason(e.target.value)} />
              <Button onClick={submit} disabled={add.isPending} className="w-full">Submit Complaint</Button>
            </CardContent>
          </Card>
        )}

        <div>
          <h3 className="font-semibold mb-2">Complaints ({complaints.length})</h3>
          {isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}
          {!isLoading && complaints.length === 0 && (
            <p className="text-sm text-muted-foreground">No complaints yet.</p>
          )}
          <div className="space-y-2">
            {complaints.map((c: any) => (
              <div key={c.id} className="border border-border rounded-lg p-3 text-sm">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={c.severity === 'high' ? 'destructive' : c.severity === 'medium' ? 'default' : 'secondary'} className="text-[10px]">
                      {c.severity}
                    </Badge>
                    {c.resolved && <Badge variant="outline" className="text-[10px]"><Check className="h-3 w-3 mr-0.5" /> resolved</Badge>}
                  </div>
                  <span className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}</span>
                </div>
                <p>{c.reason}</p>
                {!c.resolved && (
                  <Button size="sm" variant="outline" className="mt-2"
                    onClick={() => resolve.mutate(c.id, { onSuccess: () => toast.success('Resolved') })}>
                    Mark resolved
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
