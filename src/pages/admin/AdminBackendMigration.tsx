import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, CheckCircle2, Database, Loader2, ShieldAlert, SkipForward, FlaskConical } from "lucide-react";
import { useBackendMigration } from "@/hooks/useBackendMigration";

const REGIONS: { value: string; label: string }[] = [
  { value: "ap-southeast-1", label: "Singapore (ap-southeast-1) — recommended for BD" },
  { value: "ap-south-1", label: "Mumbai (ap-south-1)" },
  { value: "ap-northeast-1", label: "Tokyo (ap-northeast-1)" },
  { value: "ap-southeast-2", label: "Sydney (ap-southeast-2)" },
  { value: "us-east-1", label: "N. Virginia (us-east-1)" },
  { value: "us-east-2", label: "Ohio (us-east-2)" },
  { value: "us-west-1", label: "N. California (us-west-1)" },
  { value: "us-west-2", label: "Oregon (us-west-2)" },
  { value: "eu-west-1", label: "Ireland (eu-west-1)" },
  { value: "eu-west-2", label: "London (eu-west-2)" },
  { value: "eu-west-3", label: "Paris (eu-west-3)" },
  { value: "eu-central-1", label: "Frankfurt (eu-central-1)" },
  { value: "eu-north-1", label: "Stockholm (eu-north-1)" },
  { value: "sa-east-1", label: "São Paulo (sa-east-1)" },
  { value: "ca-central-1", label: "Canada Central (ca-central-1)" },
];

export default function AdminBackendMigration() {
  const [targetUrl, setTargetUrl] = useState("");
  const [serviceKey, setServiceKey] = useState("");
  const [dbPassword, setDbPassword] = useState("");
  const [region, setRegion] = useState("ap-southeast-1");
  const [includeBuckets, setIncludeBuckets] = useState(true);
  const [c1, setC1] = useState(false);
  const [c2, setC2] = useState(false);
  const [c3, setC3] = useState(false);

  const {
    logs, running, progress, testResult, failure,
    testConnection, runMigration, skipFailed,
  } = useBackendMigration();

  const sameProject = !!testResult && testResult.sourceRef === testResult.targetRef;
  const hasDanger = !!testResult && testResult.dangerHits.length > 0;

  const canStart = useMemo(
    () => !!testResult && !sameProject && !hasDanger && c1 && c2 && c3 && !running,
    [testResult, sameProject, hasDanger, c1, c2, c3, running],
  );

  const canDryRun = useMemo(
    () => !!testResult && !sameProject && !running,
    [testResult, sameProject, running],
  );

  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-5xl mx-auto">
      <div className="flex items-center gap-3">
        <Database className="w-6 h-6 text-primary" />
        <div>
          <h1 className="text-2xl font-extrabold">Backend Migration</h1>
          <p className="text-sm text-muted-foreground">
            অন্য Supabase project-এ পুরো backend (schema + storage) push করুন।
          </p>
        </div>
      </div>

      <Alert>
        <ShieldAlert className="w-4 h-4" />
        <AlertTitle>সতর্কতা</AlertTitle>
        <AlertDescription className="text-xs leading-relaxed">
          Service Role Key এবং DB password শুধু request চলাকালীন memory-তে থাকবে — DB-তে save হবে না।
          ভুল project-এ push করলে data overwrite হতে পারে। Test Connection-এর পর project ref ও existing tables ভালো করে যাচাই করুন।
        </AlertDescription>
      </Alert>

      {/* Step 1: Credentials */}
      <Card className="p-4 space-y-3">
        <h2 className="font-bold text-lg">Step 1 · Target Supabase Credentials</h2>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <Label className="text-xs">Project URL</Label>
            <Input
              placeholder="https://xxxxx.supabase.co"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value.trim())}
              disabled={running}
            />
          </div>
          <div>
            <Label className="text-xs">Service Role Key</Label>
            <Input
              type="password" placeholder="eyJhbGc..." value={serviceKey}
              onChange={(e) => setServiceKey(e.target.value.trim())}
              disabled={running}
            />
            <p className="text-[10px] text-muted-foreground mt-1">Settings → API → service_role secret</p>
          </div>
          <div>
            <Label className="text-xs">Database Password</Label>
            <Input
              type="password" placeholder="postgres password" value={dbPassword}
              onChange={(e) => setDbPassword(e.target.value)}
              disabled={running}
            />
            <p className="text-[10px] text-muted-foreground mt-1">Settings → Database → Connection password</p>
          </div>
          <div className="md:col-span-2">
            <Label className="text-xs">Pooler Region (must match your Supabase project's region)</Label>
            <Select value={region} onValueChange={setRegion} disabled={running}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {REGIONS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[10px] text-muted-foreground mt-1">
              Supabase Dashboard → Settings → Database → "Connection pooling" section-এ region দেখা যাবে।
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          disabled={!targetUrl || !serviceKey || !dbPassword || running}
          onClick={() => testConnection(targetUrl, serviceKey, dbPassword, region)}
        >
          🔌 Test Connection
        </Button>
      </Card>

      {/* Step 2: Verification */}
      {testResult && (
        <Card className={`p-4 space-y-3 ${sameProject || hasDanger ? "border-destructive" : "border-green-500/40"}`}>
          <h2 className="font-bold text-lg flex items-center gap-2">
            {sameProject || hasDanger ? (
              <AlertTriangle className="w-5 h-5 text-destructive" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-green-500" />
            )}
            Step 2 · Target Verification
          </h2>

          <div className="grid grid-cols-2 gap-2 text-sm font-mono bg-muted p-3 rounded">
            <div>Source (this) ref:</div><div className="font-bold">{testResult.sourceRef}</div>
            <div>Target ref:</div>
            <div className={`font-bold ${sameProject ? "text-destructive" : "text-green-600"}`}>{testResult.targetRef}</div>
            <div>Region:</div><div>{testResult.region}</div>
            <div>Target tables:</div>
            <div>{testResult.tableCount} {testResult.isEmpty ? "(empty ✅)" : "(non-empty ⚠️)"}</div>
            <div>DB size:</div><div>{testResult.dbSizeMB} MB</div>
            <div>pgcrypto:</div><div>{testResult.pgcrypto ? "✅" : "⚠️ will install"}</div>
            <div>authenticated role:</div><div>{testResult.hasAuthRole ? "✅" : "❌ missing"}</div>
            <div>Bundle generated:</div>
            <div className="text-[11px]">{new Date(testResult.bundleGeneratedAt).toLocaleString()}</div>
          </div>

          {testResult.sampleTables.length > 0 && (
            <div className="text-xs">
              <p className="font-semibold mb-1">Existing tables ({testResult.sampleTables.length}):</p>
              <div className="bg-muted p-2 rounded font-mono text-[11px] max-h-24 overflow-y-auto">
                {testResult.sampleTables.join(", ")}
              </div>
            </div>
          )}

          {sameProject && (
            <Alert variant="destructive">
              <AlertTitle>🛑 BLOCKED</AlertTitle>
              <AlertDescription>এটা আপনার নিজের live Lovable project!</AlertDescription>
            </Alert>
          )}

          {hasDanger && !sameProject && (
            <Alert variant="destructive">
              <AlertTitle>⚠️ DANGER — Production-like data পাওয়া গেছে</AlertTitle>
              <AlertDescription className="text-xs">
                Target project-এ ইতিমধ্যে এই tables আছে: <b>{testResult.dangerHits.join(", ")}</b>।
                এটা সম্ভবত একটা active restaurant project — push করলে আপনার customer data overwrite হতে পারে।
                Migration বন্ধ করা হলো। সঠিক empty project ব্যবহার করুন।
              </AlertDescription>
            </Alert>
          )}

          {!sameProject && !hasDanger && (
            <div className="space-y-2 pt-2 border-t">
              <p className="text-sm font-semibold">শুরু করার আগে নিশ্চিত করুন:</p>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={c1} onCheckedChange={(v) => setC1(!!v)} />
                <span>আমি নিশ্চিত এটা একটা <b>নতুন/empty</b> Supabase project।</span>
              </label>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={c2} onCheckedChange={(v) => setC2(!!v)} />
                <span>আমি বুঝেছি existing data থাকলে modify হতে পারে।</span>
              </label>
              <label className="flex items-start gap-2 text-sm">
                <Checkbox checked={c3} onCheckedChange={(v) => setC3(!!v)} />
                <span>উপরের target ref আমার live project ref নয় (verified)।</span>
              </label>
              <label className="flex items-center gap-2 text-sm pt-2">
                <Checkbox checked={includeBuckets} onCheckedChange={(v) => setIncludeBuckets(!!v)} />
                <span>Storage buckets তৈরি করো (recommended)</span>
              </label>
            </div>
          )}
        </Card>
      )}

      {/* Step 3: Run */}
      <Card className="p-4 space-y-3">
        <h2 className="font-bold text-lg">Step 3 · Run Migration</h2>
        <div className="flex flex-col md:flex-row gap-2">
          <Button
            variant="outline"
            disabled={!canDryRun}
            onClick={() => runMigration(targetUrl, serviceKey, dbPassword, region, false, true)}
            className="md:w-1/3"
          >
            <FlaskConical className="w-4 h-4 mr-2" /> Dry Run (3 migrations)
          </Button>
          <Button
            size="lg"
            disabled={!canStart}
            onClick={() => runMigration(targetUrl, serviceKey, dbPassword, region, includeBuckets, false)}
            className="flex-1"
          >
            {running ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Running...</> : "🚀 Start Full Migration"}
          </Button>
        </div>

        {progress.total > 0 && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Progress</span>
              <span>{progress.done} / {progress.total} ({pct}%)</span>
            </div>
            <Progress value={pct} />
          </div>
        )}

        {failure && (
          <Alert variant="destructive">
            <AlertTitle className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" /> Migration failed at {failure.filename}
            </AlertTitle>
            <AlertDescription className="space-y-2 text-xs">
              <div className="font-mono bg-black/30 p-2 rounded">{failure.error}</div>
              {failure.sqlPreview && (
                <details>
                  <summary className="cursor-pointer">Show SQL preview</summary>
                  <pre className="font-mono text-[10px] bg-black/30 p-2 rounded overflow-x-auto mt-1">
                    {failure.sqlPreview}
                  </pre>
                </details>
              )}
              <Button
                size="sm" variant="outline" disabled={running}
                onClick={() => skipFailed(targetUrl, serviceKey, dbPassword, region)}
              >
                <SkipForward className="w-3 h-3 mr-1" /> Skip & Continue
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {logs.length > 0 && (
          <div className="bg-black text-green-400 font-mono text-xs p-3 rounded h-80 overflow-y-auto whitespace-pre-wrap">
            {logs.map((l, i) => (
              <div
                key={i}
                className={
                  l.level === "err" ? "text-red-400"
                    : l.level === "warn" ? "text-yellow-400"
                    : l.level === "ok" ? "text-green-400"
                    : "text-gray-300"
                }
              >
                {new Date(l.ts).toLocaleTimeString()} · {l.msg}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Step 4: Final */}
      <Card className="p-4 space-y-2 bg-muted/30">
        <h2 className="font-bold text-lg">Step 4 · এর পর কী করবেন</h2>
        <ol className="list-decimal list-inside text-sm space-y-1">
          <li>Edge functions deploy:
            <pre className="bg-black text-green-300 p-2 rounded mt-1 text-xs overflow-x-auto">
npx supabase link --project-ref &lt;new-ref&gt;{"\n"}npx supabase functions deploy
            </pre>
          </li>
          <li>Vercel-এর environment variables update করুন:
            <code className="block bg-muted px-2 py-1 rounded mt-1 text-xs">
              VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_SUPABASE_PROJECT_ID
            </code>
          </li>
          <li>Vercel-এ redeploy করুন।</li>
          <li>নতুন project-এ super admin user হিসেবে আবার signup করুন।</li>
        </ol>
      </Card>
    </div>
  );
}
