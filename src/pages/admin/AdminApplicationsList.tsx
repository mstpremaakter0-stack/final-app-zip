import { useState } from 'react';
import { useRestaurantApplications, useRiderApplications, usePartnerApplications, useUpdateRestaurantApp, useUpdateRiderApp, useUpdatePartnerApp } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { CheckCircle, XCircle, Loader2, FileText, Phone, Mail, KeyRound } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useIsSuperAdmin } from '@/hooks/useIsSuperAdmin';

type Kind = 'restaurant' | 'rider' | 'partner';

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  contacted: 'bg-blue-100 text-blue-800',
};

export default function AdminApplicationsList({ kind }: { kind: Kind }) {
  const r = useRestaurantApplications();
  const ri = useRiderApplications();
  const p = usePartnerApplications();
  const ur = useUpdateRestaurantApp();
  const uri = useUpdateRiderApp();
  const up = useUpdatePartnerApp();

  const q = kind === 'restaurant' ? r : kind === 'rider' ? ri : p;
  const upd = kind === 'restaurant' ? ur : kind === 'rider' ? uri : up;
  const title = kind === 'restaurant' ? 'রেস্টুরেন্ট আবেদন' : kind === 'rider' ? 'রাইডার আবেদন' : 'পার্টনার আবেদন';
  const { data: isSuperAdmin } = useIsSuperAdmin();

  const [notes, setNotes] = useState<Record<string, string>>({});
  const [approving, setApproving] = useState<string | null>(null);
  const [creds, setCreds] = useState<{ email: string; password: string | null } | null>(null);

  const setStatus = async (id: string, status: string, note?: string, resetPassword?: boolean) => {
    if (kind === 'rider' && status === 'approved') {
      setApproving(id);
      const { data, error } = await supabase.functions.invoke('approve-rider-application', { body: { application_id: id, reset_password: !!resetPassword } });
      setApproving(null);
      if (error || data?.error) { toast({ title: 'Approve ব্যর্থ', description: error?.message || data?.error, variant: 'destructive' }); return; }
      if (data?.temp_password) setCreds({ email: data.email, password: data.temp_password });
      else toast({ title: 'Approved', description: `${data.email} আগে থেকেই account আছে — password অপরিবর্তিত` });
      q.refetch();
      return;
    }

    if (kind === 'restaurant' && status === 'approved') {
      setApproving(id);
      // Update the application status
      upd.mutate({ id, patch: { status, admin_note: note ?? null } });

      // Find the linked restaurant by owner email (email → auth.users → restaurants.owner_id)
      // Falls back to phone matching if email is missing.
      const application = q.data?.find((a: any) => a.id === id);

      let restaurants: any[] | null = null;
      let restErr: any = null;

      // Primary: match by email via SECURITY DEFINER function (bypasses RLS on auth.users)
      if (application?.email) {
        const { data: byEmail, error: emailErr } = await (supabase as any)
          .rpc('get_restaurants_by_owner_email', { p_email: application.email });
        if (!emailErr) {
          restaurants = byEmail || [];
        } else {
          restErr = emailErr;
        }
      }

      // Fallback: match by phone (only if email lookup returned nothing)
      if ((!restaurants || restaurants.length === 0) && application?.phone) {
        const cleanPhone = application.phone.replace(/[^0-9+]/g, '');
        if (cleanPhone.length >= 6) {
          const { data: byPhone, error: phoneErr } = await supabase
            .from('restaurants')
            .select('id, name, is_approved')
            .eq('phone', cleanPhone);
          if (!phoneErr) restaurants = byPhone || [];
          else restErr = phoneErr;
        }
      }

      if (!restErr && restaurants && restaurants.length > 0) {
        const unapproved = restaurants.filter((r: any) => !r.is_approved);
        if (unapproved.length > 0) {
          const ids = unapproved.map((r: any) => r.id);
          await supabase
            .from('restaurants')
            .update({ is_approved: true, online_enabled: true })
            .in('id', ids);
          toast({
            title: '✅ Restaurant অনুমোদিত',
            description: `${unapproved.map((r: any) => r.name).join(', ')} — এখন থেকে QR / Online Hub / Counter POS এ order নিতে পারবে।`,
          });
        } else {
          toast({ title: '✅ আবেদন অনুমোদিত', description: 'Restaurant আগে থেকেই approved ছিল।' });
        }
      } else {
        toast({
          title: '✅ আবেদন অনুমোদিত',
          description: 'Restaurant account এখনো তৈরি হয়নি — মালিক account খুললে স্বয়ংক্রিয়ভাবে activate হবে।',
        });
      }
      setApproving(null);
      q.refetch();
      return;
    }

    upd.mutate({ id, patch: { status, admin_note: note ?? null } });
  };

  const signedUrl = async (path: string) => {
    if (!path) return;
    const { data } = await supabase.storage.from('applications-docs').createSignedUrl(path, 300);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank');
    else toast({ title: 'ফাইল খুলতে সমস্যা', variant: 'destructive' });
  };

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold">{title}</h1>
      {q.isLoading && <Loader2 className="w-6 h-6 animate-spin" />}
      {q.data?.length === 0 && <p className="text-muted-foreground text-sm">কোন আবেদন নেই</p>}
      {q.data?.map((a: any) => (
        <Card key={a.id} className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-base">{a.restaurant_name || a.name}</h3>
              {kind === 'restaurant' && <p className="text-xs text-muted-foreground">মালিক: {a.owner_name}</p>}
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground mt-1">
                <span className="flex items-center gap-1"><Phone className="w-3 h-3" />{a.phone}</span>
                {a.email && <span className="flex items-center gap-1"><Mail className="w-3 h-3" />{a.email}</span>}
              </div>
            </div>
            <Badge className={STATUS_COLORS[a.status] || ''}>{a.status}</Badge>
          </div>

          {kind === 'restaurant' && (
            <div className="text-xs space-y-1">
              <p><span className="font-medium">ঠিকানা:</span> {a.address}</p>
              <p><span className="font-medium">cuisine:</span> {a.cuisine_type || '-'}</p>
              {(a.doc_urls || []).length > 0 && (
                <div className="flex gap-2 flex-wrap mt-2">
                  {a.doc_urls.map((u: string, i: number) => (
                    <Button key={i} size="sm" variant="outline" onClick={() => signedUrl(u)}><FileText className="w-3 h-3 mr-1" />ডক {i + 1}</Button>
                  ))}
                </div>
              )}
            </div>
          )}

          {kind === 'rider' && (
            <div className="text-xs space-y-1">
              <p><span className="font-medium">NID:</span> {a.nid_number || '-'} | <span className="font-medium">License:</span> {a.license_number || '-'}</p>
              <p><span className="font-medium">vehicle:</span> {a.vehicle_type || '-'} | <span className="font-medium">এলাকা:</span> {a.area || '-'}</p>
              <p><span className="font-medium">বাবা/মা:</span> {a.father_name || '-'} / {a.mother_name || '-'} | <span className="font-medium">পেশা:</span> {a.occupation || '-'}</p>
              <p><span className="font-medium">ঠিকানা:</span> {a.present_address || '-'}</p>
              <p><span className="font-medium">গ্যারান্টার:</span> {a.guarantor_name || '-'} ({a.guarantor_relation || '-'}) — {a.guarantor_phone || '-'} / NID {a.guarantor_nid || '-'}</p>
              <p><span className="font-medium">Banking:</span> {a.mobile_banking_type || '-'} — {a.mobile_banking_number || '-'} | <span className="font-medium">Phone:</span> {a.smartphone_model || '-'}</p>
              <p><span className="font-medium">গিয়ার:</span> {[a.has_thermal_bag && 'ব্যাগ', a.has_helmet && 'হেলমেট', a.has_phone_mount && 'মাউন্ট', a.has_power_bank && 'পাওয়ারব্যাংক'].filter(Boolean).join(', ') || 'নেই'}</p>
              {a.area_knowledge && <p><span className="font-medium">এলাকা পরিচিতি:</span> {a.area_knowledge}</p>}
              <p><span className="font-medium">ডিপোজিট:</span> ৳{a.security_deposit_amount || 0} | <span className="font-medium">চুক্তি:</span> {a.agreement_accepted ? '✓' : '✗'}</p>
              {a.proposed_password && a.status === 'pending' && <p className="text-green-700">🔐 Applicant নিজে password দিয়েছে — approve করলে এটাই login password হবে</p>}
              <div className="flex gap-2 mt-2 flex-wrap">
                {a.id_card_url && <Button size="sm" variant="outline" onClick={() => signedUrl(a.id_card_url)}>NID</Button>}
                {a.photo_url && <Button size="sm" variant="outline" onClick={() => signedUrl(a.photo_url)}>ছবি</Button>}
                {a.license_url && <Button size="sm" variant="outline" onClick={() => signedUrl(a.license_url)}>License</Button>}
                {a.utility_bill_url && <Button size="sm" variant="outline" onClick={() => signedUrl(a.utility_bill_url)}>বিল</Button>}
                {a.guarantor_signature_url && <Button size="sm" variant="outline" onClick={() => signedUrl(a.guarantor_signature_url)}>গ্যারান্টার</Button>}
                {a.bluebook_url && <Button size="sm" variant="outline" onClick={() => signedUrl(a.bluebook_url)}>Bluebook</Button>}
                {a.tax_token_url && <Button size="sm" variant="outline" onClick={() => signedUrl(a.tax_token_url)}>Tax</Button>}
                {a.insurance_url && <Button size="sm" variant="outline" onClick={() => signedUrl(a.insurance_url)}>Insurance</Button>}
                {a.police_clearance_url && <Button size="sm" variant="outline" onClick={() => signedUrl(a.police_clearance_url)}>Police</Button>}
              </div>
            </div>
          )}

          {kind === 'partner' && (
            <div className="text-xs space-y-1">
              <p><span className="font-medium">কোম্পানি:</span> {a.company || '-'}</p>
              <p><span className="font-medium">type:</span> {a.partnership_type}</p>
              {a.message && <p className="bg-muted p-2 rounded">{a.message}</p>}
            </div>
          )}

          {a.admin_note && <p className="text-xs italic text-muted-foreground">নোট: {a.admin_note}</p>}

          {a.status === 'pending' && (
            <div className="space-y-2">
              <Textarea placeholder="নোট (optional)" value={notes[a.id] || ''} onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })} rows={2} className="text-xs" />
              <div className="flex gap-2">
                <Button size="sm" disabled={approving === a.id} onClick={() => setStatus(a.id, kind === 'partner' ? 'contacted' : 'approved', notes[a.id])} className="flex-1">
                  {approving === a.id ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <CheckCircle className="w-3 h-3 mr-1" />}
                  {kind === 'partner' ? 'Contacted' : 'অনুমোদন'}
                </Button>
                <Button size="sm" variant="destructive" onClick={() => setStatus(a.id, 'rejected', notes[a.id])} className="flex-1">
                  <XCircle className="w-3 h-3 mr-1" />প্রত্যাখ্যান
                </Button>
              </div>
            </div>
          )}

          {kind === 'rider' && a.status === 'approved' && (
            isSuperAdmin ? (
              <div className="space-y-2">
                <p className="text-[11px] text-muted-foreground italic">
                  🔒 সাধারণত password পরিবর্তন হয় না। শুধু Super Admin চাইলে নতুন password তৈরি করতে পারে।
                </p>
                <Button size="sm" variant="outline" disabled={approving === a.id} onClick={() => {
                  if (confirm('নতুন password তৈরি হবে — পুরাতন password আর কাজ করবে না। নিশ্চিত?')) {
                    setStatus(a.id, 'approved', undefined, true);
                  }
                }}>
                  {approving === a.id ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <KeyRound className="w-3 h-3 mr-1" />}
                  নতুন password তৈরি করুন (Super Admin)
                </Button>
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground italic">
                🔒 Password একবার সেট করা হয়েছে — শুধু Super Admin reset করতে পারবে। Rider ভুলে গেলে "Forgot password" দিয়ে নিজেই reset করতে পারবে।
              </p>
            )
          )}

        </Card>
      ))}

      {creds && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setCreds(null)}>
          <Card className="max-w-sm w-full p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg">✅ Rider Approved</h3>
            <p className="text-xs text-muted-foreground">এই credentials rider কে পাঠান — `/rider/login` এ login করবে।</p>
            <div className="bg-muted p-3 rounded text-sm space-y-1 font-mono">
              <div>Email: <span className="font-bold">{creds.email}</span></div>
              <div>Password: <span className="font-bold">{creds.password}</span></div>
            </div>
            <Button className="w-full" onClick={() => { navigator.clipboard.writeText(`Flavor Rider Login:\nEmail: ${creds.email}\nPassword: ${creds.password}\nURL: ${window.location.origin}/rider/login`); toast({ title: 'Copy হয়েছে' }); }}>
              Copy login info
            </Button>
            <Button variant="outline" className="w-full" onClick={() => setCreds(null)}>বন্ধ করুন</Button>
          </Card>
        </div>
      )}
    </div>
  );
}
