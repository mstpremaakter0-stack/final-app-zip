import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Mail, Loader2, Save, Send, KeyRound } from "lucide-react";
import { toast } from "sonner";

type GmailSettings = {
  api_key: string | null;       // Gmail address (user)
  api_secret: string | null;    // App password
  sender_id: string | null;     // From name
  enabled: boolean;
};

type Tpl = {
  id: string;
  template_key: string;
  display_name: string;
  enabled: boolean;
  subject_override: string | null;
  description: string | null;
};

const TRIGGER_INFO: Record<string, { trigger: string; recipient: string; defaultSubject: string }> = {
  "owner-welcome": { trigger: "Owner signup", recipient: "Owner email", defaultSubject: "Welcome to Flavor!" },
  "order-receipt": { trigger: "Order placed", recipient: "Customer email", defaultSubject: "Your order receipt" },
  "daily-report": { trigger: "Daily cron (10 PM)", recipient: "Owner email", defaultSubject: "Today's sales summary" },
  "credit-low-alert": { trigger: "Credit balance < 100", recipient: "Owner email", defaultSubject: "⚠️ Low credit balance" },
};

export default function AdminEmailTemplates() {
  const [items, setItems] = useState<Tpl[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [testEmail, setTestEmail] = useState("");
  const [testingKey, setTestingKey] = useState<string | null>(null);

  // Gmail SMTP settings
  const [gmail, setGmail] = useState<GmailSettings>({ api_key: "", api_secret: "", sender_id: "", enabled: false });
  const [gmailLoading, setGmailLoading] = useState(true);
  const [gmailSaving, setGmailSaving] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [gmailTesting, setGmailTesting] = useState(false);

  const sendGmailTest = async () => {
    if (!testEmail.trim()) { toast.error("উপরের 'Test Email Address' field-এ recipient address দিন"); return; }
    setGmailTesting(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-gmail-email", {
        body: { mode: "test", to: testEmail.trim(), templateKey: "test" },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.message ?? "Send failed");
      toast.success(data.message ?? `Sent to ${testEmail}`);
    } catch (e: any) {
      toast.error(e.message ?? "Gmail send failed");
    } finally {
      setGmailTesting(false);
    }
  };

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("email_template_settings").select("*").order("template_key").limit(100);
    if (error) toast.error(error.message);
    else setItems((data ?? []) as Tpl[]);
    setLoading(false);
  };

  const loadGmail = async () => {
    setGmailLoading(true);
    const { data, error } = await supabase
      .from("notification_provider_settings")
      .select("api_key, api_secret, sender_id, enabled")
      .eq("provider_key", "gmail_smtp")
      .maybeSingle();
    if (!error && data) setGmail({ api_key: data.api_key ?? "", api_secret: data.api_secret ?? "", sender_id: data.sender_id ?? "", enabled: !!data.enabled });
    setGmailLoading(false);
  };

  const saveGmail = async () => {
    if (!gmail.api_key?.trim() || !gmail.api_secret?.trim() || !gmail.sender_id?.trim()) {
      toast.error("সব ৩টা field পূরণ করুন");
      return;
    }
    setGmailSaving(true);
    try {
      const { error } = await supabase
        .from("notification_provider_settings")
        .update({
          api_key: gmail.api_key.trim(),
          api_secret: gmail.api_secret.trim().replace(/\s+/g, ""),
          sender_id: gmail.sender_id.trim(),
          enabled: gmail.enabled,
        })
        .eq("provider_key", "gmail_smtp");
      if (error) throw error;
      await supabase.from("admin_actions").insert({
        admin_user_id: (await supabase.auth.getUser()).data.user?.id ?? "",
        action: "update_gmail_smtp_settings",
        target_type: "notification_provider",
        target_id: "gmail_smtp",
        metadata: { enabled: gmail.enabled, gmail_user: gmail.api_key },
      });
      toast.success("Gmail SMTP settings saved");
      loadGmail();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setGmailSaving(false);
    }
  };

  useEffect(() => { load(); loadGmail(); }, []);

  const update = (key: string, patch: Partial<Tpl>) => {
    setItems((prev) => prev.map((t) => (t.template_key === key ? { ...t, ...patch } : t)));
  };

  const save = async (t: Tpl) => {
    setSavingKey(t.template_key);
    try {
      const { error } = await supabase
        .from("email_template_settings")
        .update({ enabled: t.enabled, subject_override: t.subject_override })
        .eq("template_key", t.template_key);
      if (error) throw error;
      await supabase.from("admin_actions").insert({
        admin_user_id: (await supabase.auth.getUser()).data.user?.id ?? "",
        action: "update_email_template",
        target_type: "email_template",
        target_id: t.template_key,
        metadata: { enabled: t.enabled, subject_override: t.subject_override },
      });
      toast.success(`${t.display_name} saved`);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSavingKey(null);
    }
  };

  const sendTest = async (t: Tpl) => {
    if (!testEmail.trim()) { toast.error("Test email address din"); return; }
    setTestingKey(t.template_key);
    try {
      const { error } = await supabase.functions.invoke("send-transactional-email", {
        body: {
          templateName: t.template_key,
          recipientEmail: testEmail.trim(),
          idempotencyKey: `test-${t.template_key}-${Date.now()}`,
          templateData: { name: "Test User", orderId: "TEST-001", totalSales: 5000, currentBalance: 50 },
        },
      });
      if (error) throw error;
      toast.success(`Test email sent to ${testEmail}`);
    } catch (e: any) {
      toast.error(e.message ?? "Send failed — email infra ready ki?");
    } finally {
      setTestingKey(null);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center min-h-[300px]"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Mail className="w-6 h-6" /> Email Templates</h1>
        <p className="text-sm text-muted-foreground mt-1">Transactional email templates manage করুন। Toggle off করলে সেই template ই email পাঠাবে না।</p>
      </div>

      <Card className="border-primary/30">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound className="w-4 h-4" /> Gmail SMTP Credentials
            {gmail.enabled ? <Badge className="text-xs">Active</Badge> : <Badge variant="outline" className="text-xs">Disabled</Badge>}
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            আপনার personal Gmail থেকে email পাঠানোর জন্য App Password দিন। Limit: ৫০০ email/day।
            <br />App Password generate: <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="text-primary underline">myaccount.google.com/apppasswords</a>
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {gmailLoading ? (
            <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
          ) : (
            <>
              <div>
                <Label className="text-xs">Gmail Address (GMAIL_USER)</Label>
                <Input
                  type="email"
                  placeholder="yourname@gmail.com"
                  value={gmail.api_key ?? ""}
                  onChange={(e) => setGmail((g) => ({ ...g, api_key: e.target.value }))}
                />
              </div>
              <div>
                <Label className="text-xs">App Password (GMAIL_APP_PASSWORD) — 16 characters</Label>
                <div className="flex gap-2">
                  <Input
                    type={showPwd ? "text" : "password"}
                    placeholder="xxxx xxxx xxxx xxxx"
                    value={gmail.api_secret ?? ""}
                    onChange={(e) => setGmail((g) => ({ ...g, api_secret: e.target.value }))}
                    autoComplete="new-password"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowPwd((s) => !s)}>
                    {showPwd ? "Hide" : "Show"}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground mt-1">Spaces auto-remove হবে। Regular Gmail password নয় — আলাদা App Password।</p>
              </div>
              <div>
                <Label className="text-xs">From Name (GMAIL_FROM_NAME)</Label>
                <Input
                  placeholder="Flavor Restaurant"
                  value={gmail.sender_id ?? ""}
                  onChange={(e) => setGmail((g) => ({ ...g, sender_id: e.target.value }))}
                />
              </div>
              <div className="flex items-center justify-between gap-3 pt-2 border-t">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <Switch checked={gmail.enabled} onCheckedChange={(v) => setGmail((g) => ({ ...g, enabled: v }))} />
                  Gmail SMTP enable
                </label>
                <Button onClick={saveGmail} disabled={gmailSaving} size="sm">
                  {gmailSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                  Save Gmail Settings
                </Button>
              </div>
              <div className="pt-2 border-t">
                <p className="text-xs text-muted-foreground mb-2">💡 Save করার পর নিচের "Test Email Address" field-এ recipient দিন, তারপর এই button চাপুন:</p>
                <Button onClick={sendGmailTest} disabled={gmailTesting} size="sm" variant="outline" className="w-full">
                  {gmailTesting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                  Send Test Email via Gmail
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Test Email Address</CardTitle></CardHeader>
        <CardContent>
          <Input type="email" placeholder="your@email.com" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} />
          <p className="text-xs text-muted-foreground mt-1">প্রতিটি template এর "Send Test" button দিয়ে এই address এ test mail যাবে।</p>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {items.map((t) => {
          const info = TRIGGER_INFO[t.template_key];
          return (
            <Card key={t.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-base flex items-center gap-2">
                      {t.display_name}
                      {t.enabled ? <Badge className="text-xs">ON</Badge> : <Badge variant="outline" className="text-xs">OFF</Badge>}
                    </CardTitle>
                    <p className="text-xs text-muted-foreground mt-1">{t.description}</p>
                    {info && (
                      <div className="flex flex-wrap gap-3 mt-2 text-xs text-muted-foreground">
                        <span><b>Trigger:</b> {info.trigger}</span>
                        <span><b>To:</b> {info.recipient}</span>
                      </div>
                    )}
                  </div>
                  <Switch checked={t.enabled} onCheckedChange={(v) => update(t.template_key, { enabled: v })} />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label className="text-xs">Subject Override (optional)</Label>
                  <Input
                    value={t.subject_override ?? ""}
                    onChange={(e) => update(t.template_key, { subject_override: e.target.value || null })}
                    placeholder={info?.defaultSubject ?? "Default subject"}
                  />
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => save(t)} disabled={savingKey === t.template_key} size="sm">
                    {savingKey === t.template_key ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                    Save
                  </Button>
                  <Button onClick={() => sendTest(t)} disabled={testingKey === t.template_key || !t.enabled} size="sm" variant="outline">
                    {testingKey === t.template_key ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
                    Send Test
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
