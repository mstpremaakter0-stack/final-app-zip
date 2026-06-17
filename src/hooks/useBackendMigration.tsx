import { useCallback, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type MigrationFileMeta = {
  index: number;
  filename: string;
  checksum: string;
  size: number;
};

export type LogLine = {
  ts: number;
  level: "info" | "ok" | "warn" | "err";
  msg: string;
};

export type TestResult = {
  sourceRef: string;
  targetRef: string;
  targetUrl: string;
  region: string;
  tableCount: number;
  pgcrypto: boolean;
  hasAuthRole: boolean;
  isEmpty: boolean;
  dbSizeMB: number;
  sampleTables: string[];
  dangerHits: string[];
  bundleGeneratedAt: string;
};

export type FailureInfo = {
  filename: string;
  error: string;
  sqlPreview?: string;
  index: number;
};

const BATCH_SIZE = 10;

export function useBackendMigration() {
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [failure, setFailure] = useState<FailureInfo | null>(null);

  const log = useCallback((level: LogLine["level"], msg: string) => {
    setLogs((prev) => [...prev.slice(-499), { ts: Date.now(), level, msg }]);
  }, []);

  const call = useCallback(async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke("backend-migrator", { body });
    if (error) throw new Error(error.message);
    if (data?.error) {
      const hint = (data as any)?.hint ? ` (${(data as any).hint})` : "";
      throw new Error(data.error + hint);
    }
    return data;
  }, []);

  const testConnection = useCallback(
    async (targetUrl: string, serviceKey: string, dbPassword: string, region: string) => {
      setTestResult(null);
      setFailure(null);
      log("info", `🔌 Connecting to ${targetUrl} via ${region} ...`);
      try {
        const res = (await call({
          action: "test", targetUrl, serviceKey, dbPassword, region,
        })) as TestResult & { ok: boolean };
        setTestResult(res);
        log("ok", `✅ Connected. ref=${res.targetRef}, region=${res.region}, tables=${res.tableCount}, size=${res.dbSizeMB}MB`);
        if (res.targetRef === res.sourceRef) {
          log("err", `🛑 BLOCKED: target = current Lovable project!`);
        }
        if (res.dangerHits.length > 0) {
          log("err", `⚠️ DANGER: target already has tables: ${res.dangerHits.join(", ")}. This looks like a real project!`);
        } else if (!res.isEmpty) {
          log("warn", `⚠️ Target has ${res.tableCount} tables — will merge.`);
        }
        return res;
      } catch (e: any) {
        log("err", `❌ ${e.message}`);
        throw e;
      }
    },
    [call, log],
  );

  const runMigration = useCallback(
    async (
      targetUrl: string,
      serviceKey: string,
      dbPassword: string,
      region: string,
      includeBuckets: boolean,
      dryRun = false,
    ) => {
      setRunning(true);
      setLogs([]);
      setFailure(null);
      try {
        log("info", dryRun ? "🧪 DRY RUN (first 3 migrations only, rolled back)" : "🚀 Starting full migration...");
        const list = (await call({ action: "list" })) as { count: number; files: MigrationFileMeta[] };
        const total = dryRun ? Math.min(3, list.count) : list.count;
        log("ok", `Found ${list.count} migrations${dryRun ? ` (running ${total})` : ""}`);
        setProgress({ done: 0, total });

        log("info", "🔧 Initializing tracker on target...");
        const init = (await call({
          action: "init", targetUrl, serviceKey, dbPassword, region,
        })) as { alreadyApplied: string[] };
        log("ok", `Tracker ready. Already applied: ${init.alreadyApplied.length}`);
        if (!dryRun) setProgress({ done: init.alreadyApplied.length, total });

        let cursor = 0;
        let appliedCount = dryRun ? 0 : init.alreadyApplied.length;
        while (cursor < total) {
          const to = Math.min(cursor + BATCH_SIZE, total);
          log("info", `▶ Batch ${cursor + 1}-${to}...`);
          const res = (await call({
            action: "batch", targetUrl, serviceKey, dbPassword, region,
            from: cursor, to, dryRun,
          })) as {
            ok: boolean;
            processed: Array<{ filename: string; status: string; error?: string; sqlPreview?: string }>;
            stoppedAt?: number;
            error?: string;
          };
          for (const p of res.processed) {
            if (p.status === "applied" || p.status === "dry-ok") {
              appliedCount++;
              log("ok", `  ✅ ${p.filename}`);
            } else if (p.status === "skipped") {
              log("info", `  ⏭ ${p.filename} (already applied)`);
            } else {
              log("err", `  ❌ ${p.filename} → ${p.error}`);
              if (p.sqlPreview) {
                log("err", `     SQL: ${p.sqlPreview.slice(0, 200).replace(/\s+/g, " ")}...`);
              }
              setFailure({
                filename: p.filename,
                error: p.error || "unknown",
                sqlPreview: p.sqlPreview,
                index: res.stoppedAt ?? cursor,
              });
            }
          }
          setProgress({ done: appliedCount, total });
          if (!res.ok) throw new Error(res.error || "Batch failed");
          cursor = to;
        }

        if (!dryRun && includeBuckets) {
          log("info", "🪣 Creating storage buckets...");
          const b = (await call({
            action: "buckets", targetUrl, serviceKey, dbPassword, region,
          })) as { created: string[]; existed: string[]; failed: Array<{ id: string; error: string }> };
          b.created.forEach((id) => log("ok", `  ✅ created bucket ${id}`));
          b.existed.forEach((id) => log("info", `  ⏭ bucket ${id} already exists`));
          b.failed.forEach((f) => log("err", `  ❌ ${f.id}: ${f.error}`));
        }

        log("ok", dryRun ? "🎉 Dry run complete!" : "🎉 Migration complete!");
      } catch (e: any) {
        log("err", `❌ ${e.message}`);
      } finally {
        setRunning(false);
      }
    },
    [call, log],
  );

  const skipFailed = useCallback(
    async (targetUrl: string, serviceKey: string, dbPassword: string, region: string) => {
      if (!failure) return;
      try {
        log("warn", `⏭ Marking ${failure.filename} as skipped...`);
        await call({
          action: "skip", targetUrl, serviceKey, dbPassword, region,
          filename: failure.filename,
        });
        log("ok", `✅ Skipped. Click Start Migration again to continue.`);
        setFailure(null);
      } catch (e: any) {
        log("err", `❌ Skip failed: ${e.message}`);
      }
    },
    [call, log, failure],
  );

  return {
    logs, running, progress, testResult, failure,
    testConnection, runMigration, skipFailed, setLogs,
  };
}
