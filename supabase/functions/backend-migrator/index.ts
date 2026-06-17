// Backend Migrator — Super Admin tool that pushes the entire schema +
// seeds into a target (external) Supabase project, batched and resumable.
//
// Endpoints (single function, dispatched by `action` in body):
//   action: "test"     → validates target, returns project info + table preview
//   action: "list"     → returns bundled migrations metadata
//   action: "init"     → creates _lovable_migrations tracker table on target
//   action: "batch"    → applies a batch of migrations [from, to)
//   action: "skip"     → marks a single migration as applied (skip failed)
//   action: "buckets"  → creates required storage buckets on target

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.103.3';
import { Client as PgClient } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
import migrationsBundle from './migrations.json' with { type: 'json' };

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SOURCE_URL = Deno.env.get('SUPABASE_URL')!;
const SOURCE_ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SOURCE_PROJECT_REF = (() => {
  try { return new URL(SOURCE_URL).hostname.split('.')[0]; } catch { return ''; }
})();

type MigFile = { filename: string; sql: string; checksum: string };
const ALL_MIGRATIONS: MigFile[] = (migrationsBundle as any).files;
const BUNDLE_GENERATED_AT: string = (migrationsBundle as any).generatedAt;

const REQUIRED_BUCKETS = [
  { id: 'restaurant-assets', public: true },
  { id: 'spin-screenshots', public: false },
  { id: 'menu-images', public: true },
];

// Tables that strongly indicate "this is already a real production project"
const DANGER_TABLES = ['restaurants', 'orders', 'menu_items', 'profiles'];

const SUPPORTED_REGIONS = [
  'us-east-1', 'us-east-2', 'us-west-1', 'us-west-2',
  'eu-west-1', 'eu-west-2', 'eu-west-3', 'eu-central-1', 'eu-north-1',
  'ap-southeast-1', 'ap-southeast-2', 'ap-south-1', 'ap-northeast-1', 'ap-northeast-2',
  'sa-east-1', 'ca-central-1',
];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function buildPgConnString(targetUrl: string, dbPassword: string, region: string) {
  const ref = new URL(targetUrl).hostname.split('.')[0];
  return `postgresql://postgres.${ref}:${encodeURIComponent(dbPassword)}@aws-0-${region}.pooler.supabase.com:6543/postgres`;
}

async function pgExec(connStr: string, sql: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const client = new PgClient(connStr);
  try {
    await client.connect();
    await client.queryArray(sql);
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || String(e) };
  } finally {
    try { await client.end(); } catch { /* ignore */ }
  }
}

async function pgQuery<T = any>(connStr: string, sql: string): Promise<{ ok: true; rows: T[] } | { ok: false; error: string }> {
  const client = new PgClient(connStr);
  try {
    await client.connect();
    const r = await client.queryObject<T>(sql);
    return { ok: true, rows: r.rows };
  } catch (e: any) {
    return { ok: false, error: e?.message || String(e) };
  } finally {
    try { await client.end(); } catch { /* ignore */ }
  }
}

async function verifySuperAdmin(authHeader: string | null): Promise<{ ok: true; userId: string } | { ok: false; status: number; error: string }> {
  if (!authHeader?.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing Authorization header' };
  }
  const supabase = createClient(SOURCE_URL, SOURCE_ANON, {
    global: { headers: { Authorization: authHeader } },
  });
  const token = authHeader.slice(7);
  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data?.claims?.sub) {
    return { ok: false, status: 401, error: 'Invalid token' };
  }
  const userId = data.claims.sub as string;
  const { data: roleRow, error: roleErr } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .eq('role', 'super_admin')
    .maybeSingle();
  if (roleErr) return { ok: false, status: 500, error: roleErr.message };
  if (!roleRow) return { ok: false, status: 403, error: 'Super admin role required' };
  return { ok: true, userId };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const auth = await verifySuperAdmin(req.headers.get('Authorization'));
  if (!auth.ok) return json({ error: auth.error }, auth.status);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }

  const action = body?.action as string;
  const targetUrl: string = (body?.targetUrl || '').replace(/\/+$/, '');
  const dbPassword: string | undefined = body?.dbPassword;
  const serviceKey: string = body?.serviceKey || '';
  const region: string = (body?.region || 'ap-southeast-1').trim();

  // === LIST: pure metadata, no target needed ===
  if (action === 'list') {
    return json({
      count: ALL_MIGRATIONS.length,
      generatedAt: BUNDLE_GENERATED_AT,
      regions: SUPPORTED_REGIONS,
      files: ALL_MIGRATIONS.map((m, i) => ({
        index: i, filename: m.filename, checksum: m.checksum, size: m.sql.length,
      })),
    });
  }

  if (!targetUrl || !targetUrl.startsWith('https://')) {
    return json({ error: 'targetUrl required (https://xxx.supabase.co)' }, 400);
  }
  if (!SUPPORTED_REGIONS.includes(region)) {
    return json({ error: `unsupported region: ${region}` }, 400);
  }

  let targetRef = '';
  try { targetRef = new URL(targetUrl).hostname.split('.')[0]; } catch {}

  // SAFETY: refuse to run on source project
  if (targetRef && SOURCE_PROJECT_REF && targetRef === SOURCE_PROJECT_REF) {
    return json({
      error: 'BLOCKED: target = current Lovable Cloud project. Aborted.',
      sourceRef: SOURCE_PROJECT_REF, targetRef,
    }, 400);
  }
  if (!dbPassword) {
    return json({ error: 'dbPassword required (Supabase → Settings → Database)' }, 400);
  }

  const connStr = buildPgConnString(targetUrl, dbPassword, region);

  // === TEST ===
  if (action === 'test') {
    const res = await pgQuery<any>(
      connStr,
      `select
         (select count(*)::int from information_schema.tables where table_schema='public') as table_count,
         exists(select 1 from pg_extension where extname='pgcrypto') as ext_ok,
         exists(select 1 from pg_roles where rolname='authenticated') as auth_ok,
         pg_database_size(current_database())::bigint as db_size,
         (select array_agg(table_name order by table_name) from (
            select table_name from information_schema.tables
            where table_schema='public' order by table_name limit 20
         ) t) as sample_tables`,
    );
    if (!res.ok) {
      return json({
        error: `Connection failed: ${res.error}`,
        hint: `Check region (current: ${region}). Try a different region from the dropdown if your Supabase project is hosted elsewhere.`,
      }, 400);
    }
    const row = res.rows[0] || {};
    const sampleTables: string[] = row.sample_tables || [];
    const dangerHits = DANGER_TABLES.filter((t) => sampleTables.includes(t));
    return json({
      ok: true,
      sourceRef: SOURCE_PROJECT_REF,
      targetRef,
      targetUrl,
      region,
      tableCount: Number(row.table_count ?? 0),
      pgcrypto: !!row.ext_ok,
      hasAuthRole: !!row.auth_ok,
      isEmpty: Number(row.table_count ?? 0) === 0,
      dbSizeMB: Math.round(Number(row.db_size ?? 0) / (1024 * 1024) * 10) / 10,
      sampleTables,
      dangerHits,
      bundleGeneratedAt: BUNDLE_GENERATED_AT,
    });
  }

  // === INIT ===
  if (action === 'init') {
    const initSql = `
      create extension if not exists "pgcrypto";
      create extension if not exists "uuid-ossp";
      create table if not exists public._lovable_migrations (
        filename text primary key,
        applied_at timestamptz not null default now(),
        checksum text,
        skipped boolean not null default false
      );
      alter table public._lovable_migrations
        add column if not exists skipped boolean not null default false;
    `;
    const r = await pgExec(connStr, initSql);
    if (!r.ok) return json({ error: r.error }, 500);
    const applied = await pgQuery<{ filename: string }>(
      connStr,
      `select filename from public._lovable_migrations order by filename`,
    );
    return json({
      ok: true,
      alreadyApplied: applied.ok ? applied.rows.map((r) => r.filename) : [],
    });
  }

  // === BATCH ===
  if (action === 'batch') {
    const from = Math.max(0, parseInt(body?.from ?? '0', 10) || 0);
    const to = Math.min(ALL_MIGRATIONS.length, parseInt(body?.to ?? '0', 10) || 0);
    const dryRun: boolean = !!body?.dryRun;
    if (to <= from) return json({ error: 'invalid range' }, 400);

    const appliedRes = await pgQuery<{ filename: string }>(
      connStr, `select filename from public._lovable_migrations`,
    );
    if (!appliedRes.ok) return json({ error: `tracker read: ${appliedRes.error}` }, 500);
    const applied = new Set(appliedRes.rows.map((r) => r.filename));

    const results: Array<{ filename: string; status: string; error?: string; sqlPreview?: string }> = [];

    for (let i = from; i < to; i++) {
      const m = ALL_MIGRATIONS[i];
      if (applied.has(m.filename)) {
        results.push({ filename: m.filename, status: 'skipped' });
        continue;
      }
      let wrapped: string;
      if (dryRun) {
        // Apply then rollback — verifies SQL is valid without persisting
        wrapped = `begin;\n${m.sql}\n;rollback;`;
      } else {
        wrapped = `begin;\n${m.sql}\n;insert into public._lovable_migrations(filename,checksum) values (${quote(m.filename)}, ${quote(m.checksum)}) on conflict (filename) do nothing;\ncommit;`;
      }
      const r = await pgExec(connStr, wrapped);
      if (!r.ok) {
        results.push({
          filename: m.filename,
          status: 'failed',
          error: r.error,
          sqlPreview: m.sql.slice(0, 300),
        });
        return json({
          ok: false, processed: results, stoppedAt: i,
          error: `Migration ${m.filename} failed: ${r.error}`,
          dryRun,
        }, 200);
      }
      results.push({ filename: m.filename, status: dryRun ? 'dry-ok' : 'applied' });
    }

    return json({ ok: true, processed: results, from, to, total: ALL_MIGRATIONS.length, dryRun });
  }

  // === SKIP: mark a single migration as applied (used after manual fix) ===
  if (action === 'skip') {
    const filename: string = body?.filename || '';
    if (!filename) return json({ error: 'filename required' }, 400);
    const m = ALL_MIGRATIONS.find((x) => x.filename === filename);
    if (!m) return json({ error: 'unknown migration filename' }, 400);
    const r = await pgExec(
      connStr,
      `insert into public._lovable_migrations(filename,checksum,skipped) values (${quote(m.filename)}, ${quote(m.checksum)}, true) on conflict (filename) do update set skipped=true`,
    );
    if (!r.ok) return json({ error: r.error }, 500);
    return json({ ok: true, skipped: filename });
  }

  // === BUCKETS ===
  if (action === 'buckets') {
    const target = createClient(targetUrl, serviceKey);
    const created: string[] = [];
    const existed: string[] = [];
    const failed: Array<{ id: string; error: string }> = [];
    for (const b of REQUIRED_BUCKETS) {
      const { error } = await target.storage.createBucket(b.id, { public: b.public });
      if (!error) created.push(b.id);
      else if (/already exists/i.test(error.message)) existed.push(b.id);
      else failed.push({ id: b.id, error: error.message });
    }
    return json({ ok: failed.length === 0, created, existed, failed });
  }

  return json({ error: `unknown action: ${action}` }, 400);
});

function quote(s: string): string {
  return "'" + s.replaceAll("'", "''") + "'";
}
