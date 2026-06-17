import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { KeyRound, Loader2, Plus, Copy, Ban, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { toast } from "sonner";

const SCOPE_GROUPS: { label: string; scopes: string[] }[] = [
  { label: "Read", scopes: ["read:menu", "read:orders", "read:analytics", "read:customers", "read:staff", "read:reviews", "read:inventory", "read:reservations"] },
  { label: "Write", scopes: ["write:orders", "write:menu", "write:customers", "write:reservations", "write:reviews"] },
  { label: "Special", scopes: ["webhook:events", "admin:full"] },
];
const ALL_SCOPES = SCOPE_GROUPS.flatMap(g => g.scopes);
const FULL_APP_PRESET = [
  "read:menu", "read:orders", "read:analytics", "read:customers", "read:staff",
  "read:reviews", "read:inventory", "read:reservations",
  "write:orders", "write:customers", "write:reservations",
];

type ApiKey = {
  id: string; name: string; key_prefix: string; scopes: string[];
  enabled: boolean; created_at: string; last_used_at: string | null;
  request_count: number; revoked_at: string | null; expires_at: string | null;
  last_used_ip?: string | null;
};

export default function AdminPartnerApi() {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newScopes, setNewScopes] = useState<string[]>(["read:menu"]);
  const [newExpiry, setNewExpiry] = useState("");
  const [shownKey, setShownKey] = useState<string | null>(null);
  const [testOpen, setTestOpen] = useState(false);
  const [testKey, setTestKey] = useState<ApiKey | null>(null);
  const [testInputKey, setTestInputKey] = useState("");
  const [testEndpoint, setTestEndpoint] = useState("/restaurants");
  const [testRunning, setTestRunning] = useState(false);
  const [testResult, setTestResult] = useState<{ status: number; body: string } | null>(null);

  // Dynamic project ref from env — works with any Supabase project (Lovable Cloud or self-hosted)
  const PROJECT_REF = import.meta.env.VITE_SUPABASE_PROJECT_ID || "your-project";
  const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || `https://${PROJECT_REF}.supabase.co`;
  const PARTNER_API_BASE = `${SUPABASE_URL}/functions/v1/partner-api`;

  const openTestDialog = (k: ApiKey) => {
    setTestKey(k);
    setTestInputKey("");
    setTestEndpoint("/restaurants");
    setTestResult(null);
    setTestOpen(true);
  };

  const runTest = async () => {
    if (!testInputKey.trim()) return toast.error("API key paste korun (create-er somoy ja peyechilen)");
    setTestRunning(true);
    setTestResult(null);
    try {
      const res = await fetch(`${PARTNER_API_BASE}${testEndpoint}`, {
        method: "GET",
        headers: { "X-API-Key": testInputKey.trim() },
      });
      const text = await res.text();
      let pretty = text;
      try { pretty = JSON.stringify(JSON.parse(text), null, 2); } catch {}
      setTestResult({ status: res.status, body: pretty });
    } catch (e: any) {
      setTestResult({ status: 0, body: `Network error: ${e.message}` });
    } finally {
      setTestRunning(false);
    }
  };

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("partner_api_keys").select("*").order("created_at", { ascending: false }).limit(200);
    if (error) toast.error(error.message);
    else setKeys((data ?? []) as ApiKey[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const createKey = async () => {
    if (!newName.trim()) return toast.error("Name দিন");
    if (newScopes.length === 0) return toast.error("কমপক্ষে একটা scope select করুন");
    setCreating(true);
    try {
      const { data, error } = await supabase.functions.invoke("partner-api-key-create", {
        body: { name: newName.trim(), scopes: newScopes, expires_at: newExpiry || null },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error ?? "Failed");
      setShownKey(data.key);
      setCreateOpen(false);
      setNewName(""); setNewScopes(["read:menu"]); setNewExpiry("");
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally { setCreating(false); }
  };

  const revoke = async (id: string) => {
    if (!confirm("Revoke this key? Cannot be undone.")) return;
    const { error } = await supabase.from("partner_api_keys")
      .update({ enabled: false, revoked_at: new Date().toISOString() }).eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Key revoked"); load(); }
  };

  const statusBadge = (k: ApiKey) => {
    if (k.revoked_at) return <Badge variant="destructive">Revoked</Badge>;
    if (k.expires_at && new Date(k.expires_at) < new Date()) return <Badge variant="outline">Expired</Badge>;
    if (!k.enabled) return <Badge variant="outline">Disabled</Badge>;
    return <Badge>Active</Badge>;
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><ShieldCheck className="w-6 h-6" /> Partner API</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Third-party websites/apps-এর জন্য API keys generate করুন। Online food app, delivery rider app — সব এক key দিয়ে connect হবে।
        </p>
      </div>

      <Tabs defaultValue="keys">
        <TabsList>
          <TabsTrigger value="keys">API Keys</TabsTrigger>
          <TabsTrigger value="docs">Docs & Examples</TabsTrigger>
        </TabsList>

        <TabsContent value="keys" className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => setCreateOpen(true)}><Plus className="w-4 h-4 mr-2" /> Create New Key</Button>
          </div>

          {loading ? (
            <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
          ) : keys.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">No API keys yet. Create one to get started.</CardContent></Card>
          ) : (
            keys.map((k) => (
              <Card key={k.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <CardTitle className="text-base flex items-center gap-2">
                        <KeyRound className="w-4 h-4" /> {k.name} {statusBadge(k)}
                      </CardTitle>
                      <code className="text-xs text-muted-foreground mt-1 block">{k.key_prefix}…</code>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => openTestDialog(k)} disabled={!!k.revoked_at || !k.enabled}>
                        <Zap className="w-3 h-3 mr-1" /> Test
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => revoke(k.id)} disabled={!!k.revoked_at}>
                        <Ban className="w-3 h-3 mr-1" /> Revoke
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex flex-wrap gap-1">
                    {k.scopes.map(s => <Badge key={s} variant="secondary" className="text-xs">{s}</Badge>)}
                  </div>
                  <div className="text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
                    <span>Created: {new Date(k.created_at).toLocaleDateString()}</span>
                    <span>Last used: {k.last_used_at ? new Date(k.last_used_at).toLocaleString() : "Never"}</span>
                    <span>Requests: {k.request_count}</span>
                    {k.last_used_ip && <span>IP: <code className="text-[10px]">{k.last_used_ip}</code></span>}
                    {k.expires_at && <span>Expires: {new Date(k.expires_at).toLocaleDateString()}</span>}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="docs">
          <Card>
            <CardHeader><CardTitle className="text-base">Partner API Documentation</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="font-semibold mb-1">Base URL</p>
                <code className="block bg-muted p-2 rounded text-xs break-all">{PARTNER_API_BASE}</code>
              </div>
              <div>
                <p className="font-semibold mb-1">Authentication</p>
                <p className="text-muted-foreground">প্রতিটা request-এ header পাঠাতে হবে:</p>
                <code className="block bg-muted p-2 rounded text-xs mt-1">X-API-Key: flv_live_...</code>
              </div>
              <div>
                <p className="font-semibold mb-1">📖 Read Endpoints</p>
                <ul className="text-xs space-y-1 list-disc pl-5 text-muted-foreground">
                  <li><code>GET /restaurants</code> — আপনার সব outlet</li>
                  <li><code>GET /menu?restaurant_id=...</code></li>
                  <li><code>GET /tables?restaurant_id=...</code></li>
                  <li><code>GET /staff?restaurant_id=...</code></li>
                  <li><code>GET /customers?restaurant_id=...</code></li>
                  <li><code>GET /loyalty/wallet/:phone</code></li>
                  <li><code>GET /reviews?restaurant_id=...</code></li>
                  <li><code>GET /inventory?restaurant_id=...</code></li>
                  <li><code>GET /reservations?restaurant_id=...</code></li>
                  <li><code>GET /orders?restaurant_id=...&source=external</code></li>
                  <li><code>GET /orders/:id</code></li>
                  <li><code>GET /analytics?restaurant_id=...</code> — last 7 days</li>
                  <li><code>GET /analytics/today?restaurant_id=...</code></li>
                  <li><code>GET /pos/sales?restaurant_id=...</code></li>
                </ul>
              </div>
              <div>
                <p className="font-semibold mb-1">✍️ Write Endpoints</p>
                <ul className="text-xs space-y-1 list-disc pl-5 text-muted-foreground">
                  <li><code>POST /orders/external</code> — online food app থেকে order create (owner dashboard-এ realtime দেখাবে)</li>
                  <li><code>POST /orders/:id/assign-rider</code> — delivery rider assign</li>
                  <li><code>PATCH /orders/:id/delivery-status</code> — out_for_delivery / delivered</li>
                  <li><code>PATCH /orders/:id</code> — status / picked_up_at</li>
                  <li><code>PUT /menu/:id</code> — price / availability</li>
                  <li><code>POST /customers</code></li>
                  <li><code>POST /reservations</code></li>
                  <li><code>POST /reviews</code></li>
                </ul>
              </div>
              <div>
                <p className="font-semibold mb-1">🌐 External Order Example (online food app থেকে)</p>
                <pre className="bg-muted p-2 rounded text-xs overflow-x-auto">{`curl -X POST \\
  -H "X-API-Key: flv_live_xxx" \\
  -H "Content-Type: application/json" \\
  -d '{
    "restaurant_id": "uuid-here",
    "customer_name": "Karim",
    "customer_phone": "01712345678",
    "order_type": "pre_order_takeaway",
    "items": [
      {"name": "Burger", "price": 250, "quantity": 2}
    ],
    "partner_name": "MyDeliveryApp"
  }' \\
  ${PARTNER_API_BASE}/orders/external`}</pre>
                <p className="text-xs text-muted-foreground mt-2">→ Order owner Dashboard-এ realtime pop-up + sound 🔔</p>
              </div>
              <div>
                <p className="font-semibold mb-1">🛵 Rider Assign Example</p>
                <pre className="bg-muted p-2 rounded text-xs overflow-x-auto">{`curl -X POST \\
  -H "X-API-Key: flv_live_xxx" \\
  -H "Content-Type: application/json" \\
  -d '{"rider_name": "Rahim", "rider_phone": "01812345678"}' \\
  .../partner-api/orders/<order-id>/assign-rider`}</pre>
              </div>
              <div>
                <p className="font-semibold mb-1">📦 JavaScript fetch example</p>
                <pre className="bg-muted p-2 rounded text-xs overflow-x-auto">{`const res = await fetch(
  '${PARTNER_API_BASE}/menu?restaurant_id=YOUR_ID',
  { headers: { 'X-API-Key': 'flv_live_xxx' } }
);
const { data } = await res.json();`}</pre>
              </div>

              <div className="border-t pt-4 space-y-3">
                <p className="font-semibold">📥 Response Examples</p>

                <div>
                  <p className="text-xs font-semibold mb-1"><code>GET /restaurants</code></p>
                  <pre className="bg-muted p-2 rounded text-xs overflow-x-auto">{`{
  "data": [
    {
      "id": "uuid",
      "name": "My Restaurant",
      "slug": "my-restaurant",
      "custom_domain": null,
      "address": "Dhaka, BD",
      "phone": "01700000000",
      "tier": "free",
      "is_approved": true,
      "is_suspended": false
    }
  ]
}`}</pre>
                </div>

                <div>
                  <p className="text-xs font-semibold mb-1"><code>GET /menu?restaurant_id=...</code></p>
                  <pre className="bg-muted p-2 rounded text-xs overflow-x-auto">{`{
  "data": [
    {
      "id": "uuid",
      "restaurant_id": "uuid",
      "name": "Burger",
      "name_bn": "বার্গার",
      "description": "Juicy beef burger",
      "category": "Main Course",
      "price": 250,
      "image": "https://...",
      "is_available": true,
      "is_hot_deal": false
    }
  ]
}`}</pre>
                </div>

                <div>
                  <p className="text-xs font-semibold mb-1"><code>POST /orders/external</code></p>
                  <pre className="bg-muted p-2 rounded text-xs overflow-x-auto">{`{
  "ok": true,
  "order": {
    "id": "uuid",
    "restaurant_id": "uuid",
    "customer_name": "Karim",
    "customer_phone": "01712345678",
    "order_type": "pre_order_takeaway",
    "status": "pending",
    "total": 500,
    "source": "external",
    "external_partner_name": "MyDeliveryApp",
    "created_at": "2026-04-22T12:00:00Z"
  }
}`}</pre>
                </div>

                <div>
                  <p className="text-xs font-semibold mb-1">❌ Error Response (any endpoint)</p>
                  <pre className="bg-muted p-2 rounded text-xs overflow-x-auto">{`// 401
{ "error": "Invalid or revoked API key" }

// 403
{ "error": "Scope read:menu required" }

// 400
{ "error": "restaurant_id required" }`}</pre>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Create API Key</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Name (e.g. "Online Food App", "Delivery Rider App")</Label>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="My partner integration" />
            </div>

            {/* Quick presets */}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button" size="sm" variant="outline"
                onClick={() => setNewScopes(FULL_APP_PRESET)}
              >
                <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Full App Access (recommended for delivery app)
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setNewScopes(["read:menu", "read:orders"])}>
                Read-only
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setNewScopes([])}>Clear</Button>
            </div>

            <div>
              <Label className="text-xs">Scopes ({newScopes.length} selected)</Label>
              <div className="space-y-3 mt-2 max-h-72 overflow-y-auto border rounded p-3">
                {SCOPE_GROUPS.map(group => (
                  <div key={group.label}>
                    <p className="text-xs font-semibold text-muted-foreground mb-1.5">{group.label}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {group.scopes.map(s => (
                        <label key={s} className="flex items-center gap-2 text-sm cursor-pointer">
                          <Checkbox
                            checked={newScopes.includes(s)}
                            onCheckedChange={(c) => setNewScopes(prev => c ? [...prev, s] : prev.filter(x => x !== s))}
                          />
                          <code className="text-xs">{s}</code>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-xs">Expiry (optional)</Label>
              <Input type="date" value={newExpiry} onChange={(e) => setNewExpiry(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={createKey} disabled={creating}>
              {creating ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />} Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Show key once dialog */}
      <Dialog open={!!shownKey} onOpenChange={(o) => !o && setShownKey(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>⚠️ Save this key now</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">এই key আর কখনো দেখানো হবে না। এখনই copy করে partner কে দিন।</p>
            <div className="bg-muted p-3 rounded">
              <code className="text-xs break-all">{shownKey}</code>
            </div>
            <Button onClick={() => { navigator.clipboard.writeText(shownKey ?? ""); toast.success("Copied!"); }}>
              <Copy className="w-4 h-4 mr-2" /> Copy to clipboard
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setShownKey(null)}>I've saved it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Test Key dialog */}
      <Dialog open={testOpen} onOpenChange={setTestOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-primary" /> Test API Key
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="text-xs text-muted-foreground">
              Key: <code>{testKey?.key_prefix}…</code> · Scopes: {testKey?.scopes.join(", ")}
            </div>
            <div>
              <Label className="text-xs">Paste full API key (create-er somoy je full key peyechilen)</Label>
              <Input
                type="password"
                value={testInputKey}
                onChange={(e) => setTestInputKey(e.target.value)}
                placeholder="flv_live_..."
              />
              <p className="text-[10px] text-muted-foreground mt-1">
                Security-er jonno DB-te shudhu hash store kora — tai original key paste kora lagbe.
              </p>
            </div>
            <div>
              <Label className="text-xs">Endpoint (GET)</Label>
              <select
                value={testEndpoint}
                onChange={(e) => setTestEndpoint(e.target.value)}
                className="w-full h-9 px-3 rounded-md border border-input bg-background text-sm"
              >
                <option value="/restaurants">/restaurants</option>
                <option value="/menu">/menu</option>
                <option value="/tables">/tables</option>
                <option value="/staff">/staff</option>
                <option value="/customers">/customers</option>
                <option value="/reviews">/reviews</option>
                <option value="/inventory">/inventory</option>
                <option value="/reservations">/reservations</option>
                <option value="/orders">/orders</option>
              </select>
            </div>
            <Button onClick={runTest} disabled={testRunning} className="w-full">
              {testRunning ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
              Run test request
            </Button>
            {testResult && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Badge variant={testResult.status >= 200 && testResult.status < 300 ? "default" : "destructive"}>
                    HTTP {testResult.status || "ERR"}
                  </Badge>
                  <span className="text-xs text-muted-foreground">Response body:</span>
                </div>
                <pre className="bg-muted p-3 rounded text-xs overflow-auto max-h-64">{testResult.body}</pre>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTestOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
