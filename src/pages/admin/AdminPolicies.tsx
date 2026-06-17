import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Loader2, FileText } from "lucide-react";
import { usePlatformSettings, useUpdatePlatformSettings } from "@/hooks/usePlatformSettings";
import { supabase } from "@/integrations/supabase/client";

const AdminPolicies = () => {
  const { data: settings, isLoading } = usePlatformSettings();
  const update = useUpdatePlatformSettings();

  const [minOrder, setMinOrder] = useState("0");
  const [cancelMin, setCancelMin] = useState("5");
  const [refund, setRefund] = useState("");
  const [terms, setTerms] = useState("");

  useEffect(() => {
    if (!settings) return;
    setMinOrder(String(settings.min_order_amount ?? 0));
    setCancelMin(String(settings.order_cancel_window_minutes ?? 5));
    setRefund(settings.refund_policy_text ?? "");
    setTerms(settings.terms_text ?? "");
  }, [settings]);

  if (isLoading) {
    return <div className="p-8 grid place-items-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  }

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-3xl">
      <div className="flex items-center gap-2">
        <FileText className="w-5 h-5 text-primary" />
        <h1 className="text-2xl font-bold">Order Policies & Legal</h1>
      </div>

      <Card className="p-5 space-y-4">
        <h2 className="font-bold">Order Rules</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <Label>Minimum Order Amount</Label>
            <Input type="number" min="0" step="1" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} />
            <p className="text-xs text-muted-foreground mt-1">0 = no minimum (spam prevent korte 50+ recommend)</p>
          </div>
          <div>
            <Label>Order Cancel Window (minutes)</Label>
            <Input type="number" min="0" max="60" step="1" value={cancelMin} onChange={(e) => setCancelMin(e.target.value)} />
            <p className="text-xs text-muted-foreground mt-1">Customer order placed howar koto min porjonto cancel korte parbe</p>
          </div>
        </div>
      </Card>

      <Card className="p-5 space-y-4">
        <h2 className="font-bold">Public Refund Policy</h2>
        <Textarea rows={4} value={refund} onChange={(e) => setRefund(e.target.value)} maxLength={1000} />
      </Card>

      <Card className="p-5 space-y-4">
        <h2 className="font-bold">Terms & Conditions</h2>
        <Textarea rows={6} value={terms} onChange={(e) => setTerms(e.target.value)} maxLength={4000} />
      </Card>

      <Button
        onClick={async () => {
          const patch = {
            min_order_amount: Number(minOrder) || 0,
            order_cancel_window_minutes: Math.max(0, Math.min(60, Number(cancelMin) || 5)),
            refund_policy_text: refund,
            terms_text: terms,
          };
          update.mutate(patch);
          const { data: { user } } = await supabase.auth.getUser();
          await supabase.from("admin_actions").insert({
            admin_user_id: user?.id ?? "",
            action: "policies_update",
            target_type: "platform_settings",
            target_id: "1",
            metadata: patch,
          });
        }}
        disabled={update.isPending}
      >
        Save Policies
      </Button>
    </div>
  );
};

export default AdminPolicies;
