import { useState } from 'react';
import MorePageShell from './MorePageShell';
import { useEngagementSettings, useSubmitApplication } from '@/hooks/useEngagement';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, Upload, CheckCircle, Mail } from 'lucide-react';
import { toast } from 'sonner';

type FileKey =
  | 'id_card_url' | 'license_url' | 'photo_url' | 'utility_bill_url'
  | 'guarantor_signature_url' | 'bluebook_url' | 'tax_token_url'
  | 'insurance_url' | 'police_clearance_url';

const initial = {
  // personal
  name: '', phone: '', email: '', password: '',
  father_name: '', mother_name: '', occupation: 'student',
  present_address: '', permanent_address: '',
  nid_number: '',
  // vehicle
  vehicle_type: 'bike', license_number: '', area: '',
  // tech & banking
  smartphone_model: '', mobile_banking_type: 'bkash', mobile_banking_number: '',
  // gear
  has_thermal_bag: false, has_helmet: false, has_phone_mount: false, has_power_bank: false,
  // verification
  area_knowledge: '',
  // deposit
  security_deposit_amount: 0,
  // agreement
  agreement_accepted: false,
  // files
  id_card_url: '', license_url: '', photo_url: '', utility_bill_url: '',
  guarantor_signature_url: '', bluebook_url: '', tax_token_url: '',
  insurance_url: '', police_clearance_url: '',
  // guarantor
  guarantor_name: '', guarantor_nid: '', guarantor_phone: '', guarantor_relation: '',
};

const Section = ({ title, children }: any) => (
  <Card className="p-4 space-y-3">
    <h3 className="font-bold text-sm border-b pb-2">{title}</h3>
    {children}
  </Card>
);

type FileUploadProps = {
  k: FileKey;
  label: string;
  required?: boolean;
  value: string;
  uploadingKey: string | null;
  onPick: (file: File, k: FileKey) => void;
};
const FileUpload = ({ k, label, required, value, uploadingKey, onPick }: FileUploadProps) => (
  <div>
    <label className="text-xs font-medium">{label}{required && ' *'}</label>
    <label className="mt-1 flex items-center justify-center gap-2 border-2 border-dashed rounded-lg p-3 cursor-pointer hover:bg-muted/50">
      <Upload className="w-4 h-4" />
      <span className="text-sm">{uploadingKey === k ? 'আপলোড হচ্ছে...' : value ? '✓ আপলোড হয়েছে' : 'ফাইল বেছে নিন'}</span>
      <input type="file" className="hidden" accept="image/*,application/pdf" onChange={(e) => e.target.files?.[0] && onPick(e.target.files[0], k)} />
    </label>
  </div>
);

export default function BecomeRider() {
  const { data: s } = useEngagementSettings();
  const submit = useSubmitApplication('rider_applications');
  const [done, setDone] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [form, setForm] = useState<any>(initial);

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

  const upload = async (file: File, key: FileKey) => {
    setUploadingKey(key);
    const path = `rider/${Date.now()}-${key}-${file.name.replace(/[^\w.]/g, '_')}`;
    const { error } = await supabase.storage.from('applications-docs').upload(path, file);
    setUploadingKey(null);
    if (error) { toast.error('আপলোড ব্যর্থ'); return; }
    set(key, path);
    toast.success('আপলোড হয়েছে');
  };

  const submitForm = () => {
    if (!form.name || !form.phone || !form.email || !form.password) return toast.error('নাম, ফোন, email, password দিন');
    if (form.password.length < 6) return toast.error('Password কমপক্ষে ৬ অক্ষর');
    if (!form.nid_number) return toast.error('NID নাম্বার দিন');
    if (!form.father_name || !form.mother_name) return toast.error('বাবা ও মায়ের নাম দিন');
    if (!form.present_address) return toast.error('বর্তমান ঠিকানা দিন');
    if (!form.id_card_url || !form.photo_url) return toast.error('NID ও পাসপোর্ট সাইজ ছবি আপলোড করুন');
    if (!form.guarantor_name || !form.guarantor_nid || !form.guarantor_phone) return toast.error('গ্যারান্টারের তথ্য দিন');
    if (!form.mobile_banking_number) return toast.error('মোবাইল ব্যাংকিং নম্বর দিন');
    if (!form.agreement_accepted) return toast.error('চুক্তিতে সম্মতি দিন');

    // Map to DB (proposed_password instead of password)
    const { password, ...rest } = form;
    submit.mutate({ ...rest, proposed_password: password }, { onSuccess: () => setDone(true) });
  };

  if (done) return (
    <MorePageShell title={s?.rider_label || 'রাইডার নিয়োগ'}>
      <Card className="p-6 text-center space-y-3">
        <CheckCircle className="w-16 h-16 text-green-500 mx-auto" />
        <h2 className="font-bold text-lg">আবেদন সফলভাবে জমা হয়েছে</h2>
        <p className="text-sm text-muted-foreground">যাচাইয়ের পর Admin আপনার আবেদন অনুমোদন করবে।</p>
        <div className="bg-yellow-50 border border-yellow-200 rounded p-3 text-xs text-yellow-900 flex items-start gap-2 text-left">
          <Mail className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>অনুমোদন হলে আপনার দেওয়া <b>email</b> ও <b>password</b> দিয়ে <code>/rider/login</code> এ login করতে পারবেন। প্রক্রিয়া সম্পর্কে email এর মাধ্যমে জানানো হবে।</span>
        </div>
      </Card>
    </MorePageShell>
  );

  const fu = (k: FileKey, label: string, required?: boolean) => (
    <FileUpload k={k} label={label} required={required} value={form[k]} uploadingKey={uploadingKey} onPick={upload} />
  );


  return (
    <MorePageShell title={s?.rider_label || 'রাইডার নিয়োগ'}>
      <p className="text-sm text-muted-foreground mb-3">{s?.rider_description}</p>

      <div className="space-y-3">
        <Section title="🔐 Login তথ্য (অনুমোদনের পর এই দিয়ে login করবেন)">
          <div><label className="text-xs font-medium">Email *</label><Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} /></div>
          <div><label className="text-xs font-medium">Password * (কমপক্ষে ৬ অক্ষর)</label><Input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} /></div>
        </Section>

        <Section title="👤 ব্যক্তিগত তথ্য">
          <div><label className="text-xs font-medium">পূর্ণ নাম *</label><Input value={form.name} onChange={(e) => set('name', e.target.value)} /></div>
          <div><label className="text-xs font-medium">মোবাইল *</label><Input value={form.phone} onChange={(e) => set('phone', e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-xs font-medium">বাবার নাম *</label><Input value={form.father_name} onChange={(e) => set('father_name', e.target.value)} /></div>
            <div><label className="text-xs font-medium">মায়ের নাম *</label><Input value={form.mother_name} onChange={(e) => set('mother_name', e.target.value)} /></div>
          </div>
          <div>
            <label className="text-xs font-medium">পেশা / অবস্থা *</label>
            <Select value={form.occupation} onValueChange={(v) => set('occupation', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="student">ছাত্র (Student)</SelectItem>
                <SelectItem value="unemployed">বেকার</SelectItem>
                <SelectItem value="part_time">পার্ট-টাইম জব</SelectItem>
                <SelectItem value="full_time">ফুল-টাইম জব</SelectItem>
                <SelectItem value="freelancer">ফ্রিল্যান্সার</SelectItem>
                <SelectItem value="other">অন্যান্য</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div><label className="text-xs font-medium">NID নম্বর *</label><Input value={form.nid_number} onChange={(e) => set('nid_number', e.target.value)} /></div>
          <div><label className="text-xs font-medium">বর্তমান ঠিকানা *</label><Textarea rows={2} value={form.present_address} onChange={(e) => set('present_address', e.target.value)} /></div>
          <div><label className="text-xs font-medium">স্থায়ী ঠিকানা</label><Textarea rows={2} value={form.permanent_address} onChange={(e) => set('permanent_address', e.target.value)} /></div>
        </Section>

        <Section title="📄 ব্যক্তিগত নথিপত্র">
          {fu("id_card_url", "NID ছবি (উভয় পাশ)", true)}
          {fu("photo_url", "পাসপোর্ট সাইজ ছবি", true)}
          {fu("utility_bill_url", "ঠিকানার প্রমাণ (বিদ্যুৎ/গ্যাস বিল)")}
        </Section>

        <Section title="🛡 গ্যারান্টার তথ্য">
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-xs font-medium">নাম *</label><Input value={form.guarantor_name} onChange={(e) => set('guarantor_name', e.target.value)} /></div>
            <div><label className="text-xs font-medium">সম্পর্ক *</label><Input placeholder="বাবা/মা/ভাই" value={form.guarantor_relation} onChange={(e) => set('guarantor_relation', e.target.value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="text-xs font-medium">NID *</label><Input value={form.guarantor_nid} onChange={(e) => set('guarantor_nid', e.target.value)} /></div>
            <div><label className="text-xs font-medium">ফোন *</label><Input value={form.guarantor_phone} onChange={(e) => set('guarantor_phone', e.target.value)} /></div>
          </div>
          {fu("guarantor_signature_url", "গ্যারান্টারের স্বাক্ষর/NID ছবি")}
        </Section>

        <Section title="🏍 যানবাহন তথ্য">
          <div>
            <label className="text-xs font-medium">যানবাহন *</label>
            <Select value={form.vehicle_type} onValueChange={(v) => set('vehicle_type', v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="bicycle">সাইকেল</SelectItem>
                <SelectItem value="bike">মোটরসাইকেল</SelectItem>
                <SelectItem value="cng">CNG</SelectItem>
                <SelectItem value="car">গাড়ি</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div><label className="text-xs font-medium">ড্রাইভিং লাইসেন্স নম্বর</label><Input value={form.license_number} onChange={(e) => set('license_number', e.target.value)} /></div>
          <div><label className="text-xs font-medium">কাজের এলাকা</label><Input placeholder="ঢাকা - মিরপুর" value={form.area} onChange={(e) => set('area', e.target.value)} /></div>
          {fu("license_url", "ড্রাইভিং লাইসেন্স ছবি")}
          {fu("bluebook_url", "Bluebook / রেজিস্ট্রেশন")}
          {fu("tax_token_url", "ট্যাক্স টোকেন")}
          {fu("insurance_url", "ইন্স্যুরেন্স")}
        </Section>

        <Section title="📱 প্রযুক্তি ও মোবাইল ব্যাংকিং">
          <div><label className="text-xs font-medium">স্মার্টফোন মডেল</label><Input placeholder="Android 6.0+" value={form.smartphone_model} onChange={(e) => set('smartphone_model', e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-medium">ব্যাংকিং *</label>
              <Select value={form.mobile_banking_type} onValueChange={(v) => set('mobile_banking_type', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bkash">bKash</SelectItem>
                  <SelectItem value="nagad">Nagad</SelectItem>
                  <SelectItem value="rocket">Rocket</SelectItem>
                  <SelectItem value="upay">Upay</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><label className="text-xs font-medium">নম্বর *</label><Input value={form.mobile_banking_number} onChange={(e) => set('mobile_banking_number', e.target.value)} /></div>
          </div>
        </Section>

        <Section title="🎒 ডেলিভারি সরঞ্জাম (যা আছে চেক দিন)">
          {[
            ['has_thermal_bag', 'থার্মাল ইনসুলেটেড ব্যাগ'],
            ['has_helmet', 'হেলমেট ও সেফটি গিয়ার'],
            ['has_phone_mount', 'ফোন মাউন্ট'],
            ['has_power_bank', 'পাওয়ার ব্যাংক'],
          ].map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <Checkbox checked={form[k]} onCheckedChange={(v) => set(k, !!v)} />
              {label}
            </label>
          ))}
        </Section>

        <Section title="✅ যাচাই">
          <div><label className="text-xs font-medium">এলাকা পরিচিতি (কোন কোন রাস্তা ভালো জানেন)</label><Textarea rows={2} value={form.area_knowledge} onChange={(e) => set('area_knowledge', e.target.value)} /></div>
          {fu("police_clearance_url", "Police Clearance (যদি থাকে)")}
        </Section>

        <Section title="💰 সিকিউরিটি ডিপোজিট">
          <div><label className="text-xs font-medium">জমা দিতে রাজি (টাকা) — চাকরি ছাড়ার সময় ফেরত</label><Input type="number" value={form.security_deposit_amount} onChange={(e) => set('security_deposit_amount', Number(e.target.value))} /></div>
        </Section>

        <Card className="p-4 space-y-3 bg-muted/30">
          <label className="flex items-start gap-2 text-xs">
            <Checkbox checked={form.agreement_accepted} onCheckedChange={(v) => set('agreement_accepted', !!v)} className="mt-0.5" />
            <span>আমি Flavor এর <b>নিয়োগ চুক্তি, কমিশন কাঠামো</b> এবং <b>ডেলিভারি দায়িত্ব</b> সম্পর্কে অবগত আছি ও সম্মত। প্রদত্ত সকল তথ্য সত্য, মিথ্যা প্রমাণিত হলে আবেদন বাতিল হবে।</span>
          </label>

          <div className="bg-yellow-50 border border-yellow-200 rounded p-2 text-xs text-yellow-900 flex items-start gap-2">
            <Mail className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>আবেদনের পর Admin যাচাই করবে। অনুমোদন/বাতিলের তথ্য আপনার <b>email</b> এ জানানো হবে।</span>
          </div>

          <Button onClick={submitForm} disabled={submit.isPending} className="w-full">
            {submit.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}আবেদন জমা দিন
          </Button>
        </Card>
      </div>
    </MorePageShell>
  );
}
