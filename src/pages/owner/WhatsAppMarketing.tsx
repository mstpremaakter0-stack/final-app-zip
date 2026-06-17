import { useState } from 'react';
import { MessageCircle, Plus, Send, Loader2, Coins, Users, ChevronRight, Clock, CheckCircle2, XCircle, ShieldCheck } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useOwnerRestaurant } from '@/hooks/useOwnerRestaurant';
import {
  useWACredits, useWACampaigns, useCreateWACampaign, useSubmitWACampaign,
  useWARecipients, WACampaign, WAAudience, useWAPerMessageRate,
} from '@/hooks/useWhatsAppMarketing';
import { useMyWaCreditRequests, useCreateWaCreditRequest } from '@/hooks/useWaCreditRequests';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { PolicyAgreementNote } from '@/components/PolicyAgreementNote';

const CREDIT_PACKS = [
  { credits: 100, bdt: 100 },
  { credits: 500, bdt: 450 },
  { credits: 1000, bdt: 800 },
  { credits: 5000, bdt: 3500 },
];

const AUDIENCE_LABELS: Record<WAAudience, string> = {
  all_customers: 'সব কাস্টমার',
  loyalty_members: 'Loyalty সদস্য',
  inactive_customers: 'নিষ্ক্রিয় কাস্টমার (১৫+ দিন)',
  membership_holders: 'Membership কার্ডধারী',
};

const STATUS_META: Record<string, { label: string; color: string; icon: any }> = {
  draft: { label: 'খসড়া', color: 'bg-secondary text-secondary-foreground', icon: MessageCircle },
  sending: { label: 'Admin-এ পেন্ডিং', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400', icon: Clock },
  completed: { label: 'সম্পন্ন', color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400', icon: CheckCircle2 },
  cancelled: { label: 'বাতিল', color: 'bg-destructive/10 text-destructive', icon: XCircle },
};

const WhatsAppMarketing = () => {
  const { data: restaurant } = useOwnerRestaurant();
  const { data: credits } = useWACredits(restaurant?.id);
  const { data: campaigns = [] } = useWACampaigns(restaurant?.id);
  const { data: rate = 1 } = useWAPerMessageRate();
  const create = useCreateWACampaign(restaurant?.id);
  const submit = useSubmitWACampaign(restaurant?.id);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('হাই {name}! 👋 {restaurant} থেকে স্পেশাল অফার — আজ অর্ডার করলে ১৫% ছাড়! 🎉');
  const [audience, setAudience] = useState<WAAudience>('all_customers');
  const [requestedCount, setRequestedCount] = useState<number>(20);
  const [openCampaign, setOpenCampaign] = useState<WACampaign | null>(null);

  // Credit purchase
  const { data: myRequests = [] } = useMyWaCreditRequests(restaurant?.id);
  const createRequest = useCreateWaCreditRequest(restaurant?.id);
  const { data: platformSettings } = useQuery({
    queryKey: ['platform-bkash'],
    queryFn: async () => {
      const { data } = await supabase.from('platform_settings').select('bkash_number').eq('id', 1).maybeSingle();
      return data;
    },
  });
  const [buyOpen, setBuyOpen] = useState(false);
  const [pack, setPack] = useState(CREDIT_PACKS[1]);
  const [trxId, setTrxId] = useState('');
  const [senderNumber, setSenderNumber] = useState('');

  const submitBuyRequest = async () => {
    if (trxId.trim().length < 6) return toast({ title: 'bKash TRX ID দিন', variant: 'destructive' });
    if (senderNumber.trim().length < 10) return toast({ title: 'আপনার bKash number দিন', variant: 'destructive' });
    await createRequest.mutateAsync({ credits: pack.credits, bdt: pack.bdt, bkash_number: senderNumber.trim(), bkash_trx_id: trxId.trim() });
    setBuyOpen(false); setTrxId(''); setSenderNumber('');
  };

  const handleCreate = async () => {
    if (!name.trim() || message.trim().length < 10) {
      toast({ title: 'নাম এবং মেসেজ দরকার (১০+ অক্ষর)', variant: 'destructive' });
      return;
    }
    const campaign = await create.mutateAsync({ name, message_template: message, audience });
    toast({ title: '✅ Draft তৈরি!', description: 'এবার "Submit to Admin" চাপুন।' });
    setCreateOpen(false);
    setName(''); setMessage('হাই {name}! 👋 {restaurant} থেকে স্পেশাল অফার — আজ অর্ডার করলে ১৫% ছাড়! 🎉');
    setOpenCampaign(campaign);
    setRequestedCount(20);
  };

  const handleSubmit = async (campaignId: string, count: number) => {
    const result = await submit.mutateAsync({ campaignId, requestedCount: count });
    toast({
      title: '🚀 Admin-কে পাঠানো হয়েছে!',
      description: `${result.recipients} জনের জন্য ${result.estimated_cost} credit hold রাখা হলো। Admin send করার পর confirm করবে।`,
    });
    setOpenCampaign(null);
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold flex items-center gap-2">
          <MessageCircle className="w-6 h-6 text-primary" />
          WhatsApp Marketing
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Campaign বানান + কতজনকে পাঠাবেন বলুন → Admin send করবে → পাঠানোর পর actual credit deduct হবে।
        </p>
      </div>

      {/* Credits banner */}
      <Card className="p-4 bg-gradient-to-br from-primary/10 to-primary/5 border-primary/30">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center">
              <Coins className="w-6 h-6 text-primary" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">আপনার WhatsApp Credits</p>
              <p className="text-3xl font-extrabold">{credits?.balance || 0}</p>
              <p className="text-[10px] text-muted-foreground">
                মোট কেনা: {credits?.total_purchased || 0} · পাঠানো: {credits?.total_sent || 0} · Rate: {rate} credit/msg
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={() => setBuyOpen(true)}>
            <Coins className="w-4 h-4 mr-1" /> Credit কিনুন
          </Button>
        </div>
      </Card>

      {/* How it works */}
      <Card className="p-3 bg-secondary/30 border-dashed">
        <p className="text-xs font-bold mb-1.5 flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5 text-primary" /> এটি কীভাবে কাজ করে</p>
        <ol className="text-xs text-muted-foreground space-y-0.5 list-decimal list-inside">
          <li>Campaign বানান + কতজনকে পাঠাবেন বলুন (10/20/50…)</li>
          <li>"Submit to Admin" চাপলে credit hold হয়</li>
          <li>Admin আপনার approved list থেকে message পাঠাবে</li>
          <li>পাঠানোর পর actual count অনুযায়ী credit deduct হবে — বাকিটা ফেরত</li>
        </ol>
      </Card>

      {/* Recent credit purchase requests */}
      {myRequests.length > 0 && (
        <Card className="p-3">
          <p className="text-xs font-bold text-muted-foreground uppercase mb-2">Recent Credit Requests</p>
          <div className="space-y-1">
            {myRequests.slice(0, 5).map((r) => (
              <div key={r.id} className="flex items-center justify-between text-xs gap-2 py-1 border-b border-border/50 last:border-0">
                <span className="truncate">+{r.credits_amount} credit · ৳{r.bdt_amount} · trx {r.bkash_trx_id}</span>
                <span className={cn(
                  'text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap',
                  r.status === 'approved' && 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
                  r.status === 'pending' && 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
                  r.status === 'rejected' && 'bg-destructive/10 text-destructive',
                )}>
                  {r.status === 'approved' ? '✅ Approved' : r.status === 'pending' ? '⏳ Pending' : '❌ Rejected'}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="flex justify-end">
        <Button onClick={() => setCreateOpen(true)} className="gap-2">
          <Plus className="w-4 h-4" /> নতুন ক্যাম্পেইন
        </Button>
      </div>

      {campaigns.length === 0 && (
        <Card className="p-8 text-center">
          <MessageCircle className="w-12 h-12 mx-auto text-muted-foreground/40" />
          <p className="font-semibold mt-3">এখনো কোনো ক্যাম্পেইন নেই</p>
          <p className="text-sm text-muted-foreground mt-1">প্রথম bulk WhatsApp ক্যাম্পেইন তৈরি করুন।</p>
        </Card>
      )}

      <div className="grid gap-3">
        {campaigns.map((c) => {
          const meta = STATUS_META[c.status] ?? STATUS_META.draft;
          const SIcon = meta.icon;
          return (
            <Card key={c.id} className="p-4 hover:bg-secondary/30 cursor-pointer transition-colors" onClick={() => setOpenCampaign(c)}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold truncate">{c.name}</h3>
                    <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1', meta.color)}>
                      <SIcon className="w-3 h-3" />{meta.label}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-1">{c.message_template}</p>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground mt-2 flex-wrap">
                    <span className="flex items-center gap-1"><Users className="w-3 h-3" />{AUDIENCE_LABELS[c.audience]}</span>
                    {c.status === 'sending' && <span>{c.recipients_count} জন · {c.estimated_cost} credit hold</span>}
                    {c.status === 'completed' && <span className="text-green-600 dark:text-green-400 font-semibold">{c.actual_sent_count} পাঠানো · {c.actual_cost} credit খরচ</span>}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 mt-1" />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>নতুন WhatsApp ক্যাম্পেইন</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>ক্যাম্পেইনের নাম</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="যেমন: Eid Special Offer" />
            </div>
            <div>
              <Label>Audience</Label>
              <Select value={audience} onValueChange={(v) => setAudience(v as WAAudience)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(AUDIENCE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>মেসেজ টেমপ্লেট</Label>
              <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} />
              <p className="text-[10px] text-muted-foreground mt-1">
                <code className="bg-secondary px-1 rounded">{'{name}'}</code> = কাস্টমারের নাম, <code className="bg-secondary px-1 rounded">{'{restaurant}'}</code> = রেস্টুরেন্টের নাম
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>বাতিল</Button>
            <Button onClick={handleCreate} disabled={create.isPending}>
              {create.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Draft তৈরি করুন'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Buy credits dialog */}
      <Dialog open={buyOpen} onOpenChange={setBuyOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Coins className="w-5 h-5 text-primary" /> WhatsApp Credit কিনুন
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Card className="p-3 bg-primary/5 border-primary/20">
              <p className="text-xs font-bold mb-1">📱 Admin bKash:</p>
              <p className="font-mono text-base font-bold">{platformSettings?.bkash_number || 'এডমিন এখনো bKash সেট করেনি'}</p>
              <p className="text-[10px] text-muted-foreground mt-1">এই নম্বরে "Send Money" করুন, তারপর TRX ID নিচে দিন।</p>
            </Card>
            <div>
              <Label>Credit Pack বেছে নিন</Label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                {CREDIT_PACKS.map((p) => (
                  <button key={p.credits} type="button" onClick={() => setPack(p)}
                    className={cn('p-2 rounded-lg border-2 text-left transition-colors',
                      pack.credits === p.credits ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/50')}>
                    <p className="font-bold text-sm">{p.credits} credits</p>
                    <p className="text-xs text-muted-foreground">৳{p.bdt}</p>
                  </button>
                ))}
              </div>
            </div>
            <div><Label>আপনার bKash Number</Label><Input value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} placeholder="01XXXXXXXXX" /></div>
            <div><Label>bKash TRX ID</Label><Input value={trxId} onChange={(e) => setTrxId(e.target.value)} placeholder="যেমন: 8N7K2P9Q1R" /></div>
            <PolicyAgreementNote action="Credit কিনলে" className="text-center pt-1" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBuyOpen(false)}>বাতিল</Button>
            <Button onClick={submitBuyRequest} disabled={createRequest.isPending}>
              {createRequest.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Request পাঠান'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Campaign detail sheet */}
      {openCampaign && (
        <CampaignDetailSheet
          campaign={openCampaign}
          credits={credits?.balance || 0}
          rate={rate}
          requestedCount={requestedCount}
          setRequestedCount={setRequestedCount}
          onClose={() => setOpenCampaign(null)}
          onSubmit={handleSubmit}
          isSubmitting={submit.isPending}
        />
      )}
    </div>
  );
};

const CampaignDetailSheet = ({
  campaign, credits, rate, requestedCount, setRequestedCount, onClose, onSubmit, isSubmitting,
}: {
  campaign: WACampaign; credits: number; rate: number;
  requestedCount: number; setRequestedCount: (n: number) => void;
  onClose: () => void; onSubmit: (id: string, count: number) => void; isSubmitting: boolean;
}) => {
  const { data: recipients = [] } = useWARecipients(campaign.status !== 'draft' ? campaign.id : undefined);
  const meta = STATUS_META[campaign.status] ?? STATUS_META.draft;
  const SIcon = meta.icon;
  const estimated = Math.ceil(requestedCount * rate);
  const QUICK = [10, 20, 50, 100, 250];

  return (
    <Sheet open={true} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto">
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
            <p className="text-xs font-semibold mb-1">টেমপ্লেট</p>
            <p className="text-sm whitespace-pre-wrap">{campaign.message_template}</p>
            <p className="text-xs text-muted-foreground mt-2">Audience: {AUDIENCE_LABELS[campaign.audience]}</p>
          </Card>

          {campaign.status === 'draft' && (
            <div className="space-y-3">
              <div>
                <Label>কতজনকে পাঠাবেন?</Label>
                <div className="flex flex-wrap gap-1.5 mt-1.5 mb-2">
                  {QUICK.map((n) => (
                    <button key={n} type="button" onClick={() => setRequestedCount(n)}
                      className={cn('px-3 py-1 rounded-full text-xs font-semibold border transition-colors',
                        requestedCount === n ? 'bg-primary text-primary-foreground border-primary' : 'border-border hover:bg-secondary')}>
                      {n} জন
                    </button>
                  ))}
                </div>
                <Input type="number" min={1} value={requestedCount}
                  onChange={(e) => setRequestedCount(Math.max(1, parseInt(e.target.value) || 1))} />
              </div>
              <Card className="p-3 bg-primary/5 border-primary/20">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Per message:</span>
                  <span className="font-semibold">{rate} credit</span>
                </div>
                <div className="flex items-center justify-between text-sm mt-1">
                  <span className="text-muted-foreground">Hold (max):</span>
                  <span className="font-bold text-primary">{estimated} credit</span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-2">
                  💡 Submit করলে {estimated} credit hold হবে। Admin send করার পর actual count অনুযায়ী চার্জ হবে — বাকিটা auto refund।
                </p>
                <p className="text-[10px] text-muted-foreground mt-1">আপনার balance: <strong>{credits} credits</strong></p>
              </Card>
              <Button
                onClick={() => onSubmit(campaign.id, requestedCount)}
                disabled={isSubmitting || credits < estimated}
                className="w-full gap-2"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Admin-কে Submit করুন
              </Button>
              <PolicyAgreementNote action="Submit করলে" className="text-center" />
              {credits < estimated && (
                <p className="text-xs text-destructive text-center">⚠️ {estimated - credits} credit কম — আগে কিনুন</p>
              )}
            </div>
          )}

          {campaign.status === 'sending' && (
            <Card className="p-4 bg-amber-50 dark:bg-amber-900/20 border-amber-300 dark:border-amber-700">
              <div className="flex items-start gap-2">
                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm">Admin-এ পেন্ডিং</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {campaign.recipients_count} জনের জন্য {campaign.estimated_cost} credit hold আছে। Admin পাঠানো শেষ করে confirm করলে বাকি credit ফেরত পাবেন।
                  </p>
                </div>
              </div>
            </Card>
          )}

          {campaign.status === 'completed' && (
            <Card className="p-4 bg-green-50 dark:bg-green-900/20 border-green-300 dark:border-green-700">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm">
                  <p className="font-bold">সম্পন্ন!</p>
                  <p className="text-xs">Admin <strong>{campaign.actual_sent_count}</strong> জনকে পাঠিয়েছে।</p>
                  <p className="text-xs">Final cost: <strong>{campaign.actual_cost} credit</strong></p>
                  {(campaign.estimated_cost ?? 0) > (campaign.actual_cost ?? 0) && (
                    <p className="text-xs text-green-700 dark:text-green-400">↩️ {(campaign.estimated_cost ?? 0) - (campaign.actual_cost ?? 0)} credit ফেরত দেওয়া হয়েছে</p>
                  )}
                  {campaign.admin_note && (
                    <p className="text-xs text-muted-foreground mt-2 italic">Admin note: "{campaign.admin_note}"</p>
                  )}
                </div>
              </div>
            </Card>
          )}

          {campaign.status === 'cancelled' && (
            <Card className="p-4 bg-destructive/10 border-destructive/30">
              <div className="flex items-start gap-2">
                <XCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm">বাতিল</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    সব hold credit ({campaign.estimated_cost}) ফেরত দেওয়া হয়েছে।
                  </p>
                  {campaign.admin_note && (
                    <p className="text-xs text-muted-foreground mt-2 italic">Admin: "{campaign.admin_note}"</p>
                  )}
                </div>
              </div>
            </Card>
          )}

          {campaign.status !== 'draft' && recipients.length > 0 && (
            <div>
              <p className="text-xs font-semibold mb-2 text-muted-foreground">Recipient Preview ({recipients.length})</p>
              <div className="space-y-1 max-h-60 overflow-y-auto">
                {recipients.slice(0, 30).map((r) => (
                  <div key={r.id} className="flex items-center justify-between text-xs py-1.5 px-2 rounded bg-muted/50">
                    <span>{r.customer_name || 'Customer'}</span>
                    <span className="font-mono text-muted-foreground">
                      {r.customer_phone.slice(0, 3)}****{r.customer_phone.slice(-3)}
                    </span>
                  </div>
                ))}
                {recipients.length > 30 && <p className="text-[10px] text-center text-muted-foreground py-1">+{recipients.length - 30} আরও…</p>}
              </div>
              <p className="text-[10px] text-muted-foreground mt-2">🔒 Privacy-র জন্য phone masked — full list শুধু admin দেখে।</p>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default WhatsAppMarketing;
