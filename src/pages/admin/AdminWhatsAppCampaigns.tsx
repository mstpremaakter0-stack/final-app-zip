import { useState } from 'react';
import { MessageCircle, Loader2, CheckCircle2, XCircle, Clock, Settings, Phone, Building2, Send, MessageSquare } from 'lucide-react';
import { AdminEmptyState } from '@/components/admin/AdminEmptyState';
import { SkeletonList } from '@/components/admin/AdminSkeleton';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  useAdminWACampaigns, useAdminCompleteWACampaign, useAdminCancelWACampaign,
  useWAPerMessageRate, useUpdateWARate, useWARecipients,
} from '@/hooks/useWhatsAppMarketing';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const STATUS_META: Record<string, { label: string; color: string; icon: any }> = {
  draft: { label: 'খসড়া', color: 'bg-secondary text-secondary-foreground', icon: MessageCircle },
  sending: { label: 'Pending', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400', icon: Clock },
  completed: { label: 'Completed', color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400', icon: CheckCircle2 },
  cancelled: { label: 'Cancelled', color: 'bg-destructive/10 text-destructive', icon: XCircle },
};

const AdminWhatsAppCampaigns = () => {
  const { data: campaigns = [], isLoading } = useAdminWACampaigns();
  const { data: rate = 1 } = useWAPerMessageRate();
  const updateRate = useUpdateWARate();

  const [openId, setOpenId] = useState<string | null>(null);
  const [tab, setTab] = useState('pending');
  const [rateInput, setRateInput] = useState<string>(String(rate));
  const [rateOpen, setRateOpen] = useState(false);

  const open = campaigns.find((c) => c.id === openId) ?? null;
  const filtered = campaigns.filter((c) => {
    if (tab === 'pending') return c.status === 'sending';
    if (tab === 'completed') return c.status === 'completed';
    if (tab === 'cancelled') return c.status === 'cancelled';
    return true;
  });

  const pendingCount = campaigns.filter((c) => c.status === 'sending').length;

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <MessageCircle className="w-6 h-6 text-primary" />
            WhatsApp Campaigns
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Owner-দের WhatsApp campaign requests দেখুন, send করুন এবং complete mark করুন।
          </p>
        </div>
        <Button variant="outline" onClick={() => { setRateInput(String(rate)); setRateOpen(true); }}>
          <Settings className="w-4 h-4 mr-1" /> Rate: {rate} credit/msg
        </Button>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="pending">
            Pending {pendingCount > 0 && <span className="ml-1.5 text-[10px] bg-amber-500 text-white rounded-full px-1.5">{pendingCount}</span>}
          </TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
          <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="space-y-2 mt-3">
          {isLoading && <div className="py-2"><SkeletonList rows={4} /></div>}
          {!isLoading && filtered.length === 0 && (
            <AdminEmptyState
              icon={MessageSquare}
              title="কোনো Campaign নেই"
              description="WhatsApp campaign তৈরি করুন। Scheduled, running এবং completed campaigns এখানে দেখা যাবে।"
              colorClass="text-green-600"
              bgClass="bg-green-500/10"
            />
          )}
          {filtered.map((c) => {
            const meta = STATUS_META[c.status] ?? STATUS_META.draft;
            const SIcon = meta.icon;
            return (
              <Card key={c.id} className="p-4 hover:bg-secondary/30 cursor-pointer" onClick={() => setOpenId(c.id)}>
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold truncate">{c.name}</h3>
                      <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1', meta.color)}>
                        <SIcon className="w-3 h-3" />{meta.label}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                      <Building2 className="w-3 h-3" />
                      {c.restaurants?.name || 'Unknown'}
                    </p>
                    <p className="text-xs mt-2 line-clamp-1">{c.message_template}</p>
                  </div>
                  <div className="text-right text-xs">
                    {c.status === 'sending' && (
                      <>
                        <p className="font-bold">{c.recipients_count} recipients</p>
                        <p className="text-muted-foreground">{c.estimated_cost} credit hold</p>
                      </>
                    )}
                    {c.status === 'completed' && (
                      <>
                        <p className="font-bold text-green-600">{c.actual_sent_count} sent</p>
                        <p className="text-muted-foreground">{c.actual_cost} credit</p>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </TabsContent>
      </Tabs>

      {open && <AdminCampaignSheet campaign={open} onClose={() => setOpenId(null)} defaultRate={rate} />}

      <Dialog open={rateOpen} onOpenChange={setRateOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Per-message Rate</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>প্রতি message কত credit খরচ হবে?</Label>
            <Input type="number" step="0.1" min="0" value={rateInput} onChange={(e) => setRateInput(e.target.value)} />
            <p className="text-xs text-muted-foreground">নতুন campaign থেকে এই rate apply হবে।</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRateOpen(false)}>বাতিল</Button>
            <Button onClick={async () => {
              const v = Number(rateInput);
              if (!isFinite(v) || v < 0) return toast({ title: 'Invalid rate', variant: 'destructive' });
              await updateRate.mutateAsync(v);
              setRateOpen(false);
            }} disabled={updateRate.isPending}>
              {updateRate.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const AdminCampaignSheet = ({
  campaign, onClose, defaultRate,
}: {
  campaign: any; onClose: () => void; defaultRate: number;
}) => {
  const { data: recipients = [] } = useWARecipients(campaign.id);
  const complete = useAdminCompleteWACampaign();
  const cancel = useAdminCancelWACampaign();
  const meta = STATUS_META[campaign.status] ?? STATUS_META.draft;
  const SIcon = meta.icon;

  const [actualSent, setActualSent] = useState<number>(campaign.recipients_count);
  const [finalRate, setFinalRate] = useState<string>(String(campaign.per_message_rate ?? defaultRate));
  const [adminNote, setAdminNote] = useState<string>('');
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelOpen, setCancelOpen] = useState(false);

  const sendOne = (r: any) => {
    const cleanPhone = r.customer_phone.replace(/[^0-9]/g, '');
    const phoneWithCountry = cleanPhone.startsWith('880') ? cleanPhone : '880' + cleanPhone.replace(/^0/, '');
    const url = `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(r.personalized_message)}`;
    window.open(url, '_blank');
  };

  const sendAll = async () => {
    if (!confirm(`${recipients.length} টা WhatsApp tab খুলবে। চালিয়ে যাবেন?`)) return;
    for (const r of recipients) {
      await new Promise((res) => setTimeout(res, 400));
      sendOne(r);
    }
  };

  const handleComplete = async () => {
    const rate = Number(finalRate);
    if (!isFinite(rate) || rate < 0) return toast({ title: 'Invalid rate', variant: 'destructive' });
    if (actualSent < 0 || actualSent > campaign.recipients_count) {
      return toast({ title: `0 থেকে ${campaign.recipients_count} এর মধ্যে হতে হবে`, variant: 'destructive' });
    }
    const result = await complete.mutateAsync({
      campaignId: campaign.id, actualSent, finalRate: rate, note: adminNote || undefined,
    });
    toast({
      title: '✅ Complete!',
      description: `${result.final_cost} credit deduct, ${result.refunded} credit refund হয়েছে।`,
    });
    onClose();
  };

  const handleCancel = async () => {
    await cancel.mutateAsync({ campaignId: campaign.id, reason: cancelReason || undefined });
    toast({ title: 'Cancelled — credits refunded' });
    setCancelOpen(false);
    onClose();
  };

  return (
    <Sheet open={true} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 flex-wrap">
            {campaign.name}
            <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1', meta.color)}>
              <SIcon className="w-3 h-3" />{meta.label}
            </span>
          </SheetTitle>
        </SheetHeader>
        <div className="space-y-4 mt-4">
          <Card className="p-3 bg-secondary/30">
            <p className="text-[10px] font-bold text-muted-foreground uppercase">Restaurant</p>
            <p className="text-sm font-bold">{campaign.restaurants?.name || 'Unknown'}</p>
            <p className="text-[10px] font-bold text-muted-foreground uppercase mt-2">Template</p>
            <p className="text-sm whitespace-pre-wrap">{campaign.message_template}</p>
            <div className="grid grid-cols-2 gap-2 mt-3 text-xs">
              <div><span className="text-muted-foreground">Recipients:</span> <strong>{campaign.recipients_count}</strong></div>
              <div><span className="text-muted-foreground">Hold:</span> <strong>{campaign.estimated_cost} credit</strong></div>
              <div><span className="text-muted-foreground">Rate:</span> <strong>{campaign.per_message_rate}/msg</strong></div>
              <div><span className="text-muted-foreground">Audience:</span> <strong>{campaign.audience}</strong></div>
            </div>
          </Card>

          {campaign.status === 'sending' && (
            <>
              <div className="flex gap-2 flex-wrap">
                <Button onClick={sendAll} className="gap-2 bg-green-600 hover:bg-green-700 text-white flex-1">
                  <Send className="w-4 h-4" /> সবাইকে WhatsApp খুলুন ({recipients.length})
                </Button>
                <Button variant="destructive" onClick={() => setCancelOpen(true)}>
                  <XCircle className="w-4 h-4 mr-1" /> Cancel
                </Button>
              </div>

              <Card className="p-3">
                <p className="text-xs font-bold mb-2">Recipient List ({recipients.length})</p>
                <div className="max-h-72 overflow-y-auto space-y-1">
                  {recipients.map((r) => (
                    <div key={r.id} className="flex items-center justify-between py-1.5 px-2 text-xs rounded hover:bg-secondary/50">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">{r.customer_name || 'Customer'}</p>
                        <p className="font-mono text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" />{r.customer_phone}</p>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => sendOne(r)}>
                        <Send className="w-3 h-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="p-4 border-primary/30 bg-primary/5">
                <p className="font-bold text-sm mb-3">✅ পাঠানো শেষে Complete করুন</p>
                <div className="space-y-3">
                  <div>
                    <Label>কতজনকে আসলে পাঠিয়েছেন?</Label>
                    <Input type="number" min={0} max={campaign.recipients_count} value={actualSent}
                      onChange={(e) => setActualSent(Math.max(0, parseInt(e.target.value) || 0))} />
                    <p className="text-[10px] text-muted-foreground mt-1">Max: {campaign.recipients_count}</p>
                  </div>
                  <div>
                    <Label>Final rate (per message)</Label>
                    <Input type="number" step="0.1" min="0" value={finalRate}
                      onChange={(e) => setFinalRate(e.target.value)} />
                    <p className="text-[10px] text-muted-foreground mt-1">
                      Final cost: <strong>{Math.ceil(actualSent * Number(finalRate || 0))} credit</strong> ·
                      Refund: <strong>{Math.max(0, campaign.estimated_cost - Math.ceil(actualSent * Number(finalRate || 0)))} credit</strong>
                    </p>
                  </div>
                  <div>
                    <Label>Note (optional)</Label>
                    <Textarea rows={2} value={adminNote} onChange={(e) => setAdminNote(e.target.value)} placeholder="Owner-কে জানানোর কিছু..." />
                  </div>
                  <Button onClick={handleComplete} disabled={complete.isPending} className="w-full gap-2">
                    {complete.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    Mark Complete & Charge
                  </Button>
                </div>
              </Card>
            </>
          )}

          {campaign.status === 'completed' && (
            <Card className="p-3 bg-green-50 dark:bg-green-900/20">
              <p className="text-sm">Sent <strong>{campaign.actual_sent_count}</strong> · Charged <strong>{campaign.actual_cost} credit</strong></p>
              {campaign.admin_note && <p className="text-xs italic mt-2">"{campaign.admin_note}"</p>}
            </Card>
          )}

          {campaign.status === 'cancelled' && (
            <Card className="p-3 bg-destructive/10">
              <p className="text-sm">Cancelled · {campaign.estimated_cost} credit refunded</p>
              {campaign.admin_note && <p className="text-xs italic mt-2">"{campaign.admin_note}"</p>}
            </Card>
          )}
        </div>

        <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>Cancel Campaign?</DialogTitle></DialogHeader>
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">সব hold credit ({campaign.estimated_cost}) owner-কে refund করা হবে।</p>
              <Label>Reason (optional)</Label>
              <Textarea rows={2} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCancelOpen(false)}>না</Button>
              <Button variant="destructive" onClick={handleCancel} disabled={cancel.isPending}>
                {cancel.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Cancel & Refund'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
};

export default AdminWhatsAppCampaigns;
