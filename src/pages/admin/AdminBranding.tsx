import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Loader2, Sparkles } from "lucide-react";
import { usePlatformSettings, useUpdatePlatformSettings } from "@/hooks/usePlatformSettings";
import { AppSettingsCard } from "@/components/admin/AppSettingsCard";
import { TrackingPixelsCard } from "@/components/admin/TrackingPixelsCard";

const AdminBranding = () => {
  const { data: settings, isLoading } = usePlatformSettings();
  const update = useUpdatePlatformSettings();

  const [appName, setAppName] = useState("");
  const [appTagline, setAppTagline] = useState("");
  const [giftTag, setGiftTag] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [supportEmail, setSupportEmail] = useState("");

  useEffect(() => {
    if (!settings) return;
    setAppName(settings.app_name ?? "");
    setAppTagline(settings.app_tagline ?? "");
    setGiftTag(settings.gift_card_tagline ?? "");
    setSupportPhone(settings.support_phone ?? "");
    setSupportEmail(settings.support_email ?? "");
  }, [settings]);

  if (isLoading) {
    return <div className="p-8 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-3xl">
      <div className="flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-primary" />
        <h1 className="text-2xl font-bold">Branding & Support</h1>
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="font-bold">App Identity</h2>
        <div>
          <Label>App Name</Label>
          <Input value={appName} onChange={(e) => setAppName(e.target.value)} maxLength={40} />
        </div>
        <div>
          <Label>App Tagline</Label>
          <Input value={appTagline} onChange={(e) => setAppTagline(e.target.value)} maxLength={100} />
        </div>
        <div>
          <Label>Gift Card Tagline</Label>
          <Textarea rows={2} value={giftTag} onChange={(e) => setGiftTag(e.target.value)} maxLength={140} />
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <h2 className="font-bold">Support Contact</h2>
        <p className="text-xs text-muted-foreground">Customers/owners issue dile ei contact-e jabe.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label>Support Phone</Label>
            <Input value={supportPhone} onChange={(e) => setSupportPhone(e.target.value)} placeholder="+8801XXXXXXXXX" />
          </div>
          <div>
            <Label>Support Email</Label>
            <Input type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} placeholder="help@example.com" />
          </div>
        </div>
      </Card>

      <Button
        onClick={() =>
          update.mutate({
            app_name: appName,
            app_tagline: appTagline,
            gift_card_tagline: giftTag,
            support_phone: supportPhone || null,
            support_email: supportEmail || null,
          })
        }
        disabled={update.isPending}
      >
        Save All
      </Button>

      <AppSettingsCard />
      <TrackingPixelsCard />
    </div>
  );
};

export default AdminBranding;
