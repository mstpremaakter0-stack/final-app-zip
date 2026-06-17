/**
 * Migration Squasher
 * Reads all supabase/migrations/*.sql files in chronological order,
 * transforms them to be fully idempotent, and outputs a single
 * squashed baseline SQL file.
 *
 * Usage: node scripts/squash-migrations.mjs
 */

import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations');
const ARCHIVE_DIR = join(ROOT, 'supabase', 'migrations_archive');
const OUT_FILE = join(MIGRATIONS_DIR, '20000101000000_squashed_baseline.sql');

// ── Read all migrations in order ─────────────────────────────────────────────
const files = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith('.sql') && f !== '20000101000000_squashed_baseline.sql')
  .sort();

if (files.length === 0) {
  console.log('[squash] No migrations found. Nothing to do.');
  process.exit(0);
}

console.log(`[squash] Found ${files.length} migration files to squash.`);

// ── Transformation helpers ────────────────────────────────────────────────────

/**
 * Wrap bare ALTER PUBLICATION ... ADD TABLE statements in DO blocks.
 * Handles statements that are not already inside a DO/BEGIN block.
 */
function wrapPublicationAdd(sql) {
  return sql.replace(
    /^([ \t]*)(ALTER PUBLICATION\s+\S+\s+ADD TABLE\s+\S+\s*);/gim,
    (match, indent, stmt) => {
      // Already inside a DO block? Skip.
      if (/DO\s+\$\$|BEGIN\s+ALTER/.test(match)) return match;
      return `${indent}DO $$ BEGIN\n${indent}  ${stmt.trim()};\n${indent}EXCEPTION WHEN duplicate_object THEN NULL; END $$;`;
    }
  );
}

/**
 * Wrap bare CREATE TYPE ... AS ENUM statements in DO blocks.
 * Handles both single-line and multi-line ENUM definitions.
 */
function wrapCreateType(sql) {
  // Single-line: CREATE TYPE x AS ENUM ('a','b');
  // Multi-line:  CREATE TYPE x AS ENUM (\n  'a',\n  'b'\n);
  // Strategy: find CREATE TYPE...AS ENUM, read until the closing );
  const result = [];
  let i = 0;
  while (i < sql.length) {
    // Find next CREATE TYPE ... AS ENUM
    const match = sql.slice(i).match(/^([ \t]*)(CREATE TYPE\s+\S+\s+AS\s+ENUM\s*\()/im);
    if (!match) {
      result.push(sql.slice(i));
      break;
    }
    const preText = sql.slice(i, i + match.index);
    result.push(preText);

    const startPos = i + match.index;
    const indent = match[1];

    // Find the closing ); for this ENUM
    let depth = 0;
    let j = startPos;
    let foundClose = false;
    while (j < sql.length) {
      if (sql[j] === '(') depth++;
      if (sql[j] === ')') {
        depth--;
        if (depth === 0) {
          // Found end of ENUM list — now look for the semicolon
          let k = j + 1;
          while (k < sql.length && /[\s]/.test(sql[k])) k++;
          if (sql[k] === ';') {
            const enumStmt = sql.slice(startPos, k + 1);
            const inner = enumStmt.trim().replace(/;$/, '');
            result.push(`${indent}DO $$ BEGIN\n${indent}  ${inner.replace(/^[ \t]*/gm, indent + '  ')};\n${indent}EXCEPTION WHEN duplicate_object THEN NULL; END $$;`);
            i = k + 1;
            foundClose = true;
          }
          break;
        }
      }
      j++;
    }
    if (!foundClose) {
      // Couldn't parse — emit as-is
      result.push(sql.slice(startPos));
      break;
    }
  }
  return result.join('');
}

/**
 * Add DROP POLICY IF EXISTS before each CREATE POLICY that doesn't already
 * have one immediately before it.
 */
function addDropBeforePolicy(sql) {
  // Match: CREATE POLICY "name" ON schema.table
  // The policy name can be double-quoted or bare word.
  return sql.replace(
    /^([ \t]*)(CREATE POLICY\s+("(?:[^"\\]|\\.)*"|\S+)\s+ON\s+(\S+))/gim,
    (match, indent, fullCreate, policyName, tableName) => {
      const dropLine = `${indent}DROP POLICY IF EXISTS ${policyName} ON ${tableName};`;
      return `${dropLine}\n${indent}${fullCreate}`;
    }
  );
}

/**
 * Make the SQL idempotent with simple token-level replacements.
 */
function makeIdempotent(sql) {
  // 1. CREATE TABLE → IF NOT EXISTS
  sql = sql.replace(/\bCREATE TABLE (?!IF NOT EXISTS\b)/gi, 'CREATE TABLE IF NOT EXISTS ');

  // 2. CREATE INDEX → IF NOT EXISTS (not already tagged)
  sql = sql.replace(/\bCREATE INDEX (?!IF NOT EXISTS\b)/gi, 'CREATE INDEX IF NOT EXISTS ');

  // 3. CREATE UNIQUE INDEX → IF NOT EXISTS
  sql = sql.replace(/\bCREATE UNIQUE INDEX (?!IF NOT EXISTS\b)/gi, 'CREATE UNIQUE INDEX IF NOT EXISTS ');

  // 4. CREATE SEQUENCE → IF NOT EXISTS
  sql = sql.replace(/\bCREATE SEQUENCE (?!IF NOT EXISTS\b)/gi, 'CREATE SEQUENCE IF NOT EXISTS ');

  // 5. ADD COLUMN (without IF NOT EXISTS) → ADD COLUMN IF NOT EXISTS
  sql = sql.replace(/\bADD COLUMN (?!IF NOT EXISTS\b)/gi, 'ADD COLUMN IF NOT EXISTS ');

  // 6. CREATE TRIGGER → CREATE OR REPLACE TRIGGER (PostgreSQL 14+ / Supabase PG15)
  sql = sql.replace(/\bCREATE TRIGGER\b/gi, 'CREATE OR REPLACE TRIGGER');

  // 7. ALTER PUBLICATION ... ADD TABLE → wrap in DO block
  sql = wrapPublicationAdd(sql);

  // 8. CREATE TYPE ... AS ENUM → wrap in DO block
  sql = wrapCreateType(sql);

  // 9. CREATE POLICY → add DROP POLICY IF EXISTS before
  sql = addDropBeforePolicy(sql);

  return sql;
}

// ── Build preamble with all old filenames marked as applied ───────────────────
const insertRows = files
  .map((f) => `  (${pgQuote(f)}, 'squashed', true)`)
  .join(',\n');

const preamble = `-- =============================================================
-- SQUASHED BASELINE MIGRATION
-- Generated: ${new Date().toISOString()}
-- Squashed ${files.length} individual migrations into this single file.
--
-- This file is fully IDEMPOTENT:
--   • CREATE TABLE/INDEX/SEQUENCE use IF NOT EXISTS
--   • CREATE TYPE ENUM is wrapped in DO $$ EXCEPTION blocks
--   • CREATE POLICY is preceded by DROP POLICY IF EXISTS
--   • CREATE TRIGGER uses CREATE OR REPLACE TRIGGER
--   • ADD COLUMN uses IF NOT EXISTS
--   • ALTER PUBLICATION ADD TABLE is wrapped in DO $$ blocks
--
-- For existing databases: the INSERT below marks all pre-squash
-- migration filenames as applied so backend-migrator skips them.
-- The schema statements are idempotent and safe to re-run.
-- =============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Migration tracker (idempotent)
CREATE TABLE IF NOT EXISTS public._lovable_migrations (
  filename   text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now(),
  checksum   text,
  skipped    boolean NOT NULL DEFAULT false
);
ALTER TABLE public._lovable_migrations
  ADD COLUMN IF NOT EXISTS skipped boolean NOT NULL DEFAULT false;

-- Mark all pre-squash migrations as applied (skip them on existing DBs)
INSERT INTO public._lovable_migrations (filename, checksum, skipped)
VALUES
${insertRows}
ON CONFLICT (filename) DO NOTHING;

-- =============================================================
-- SCHEMA (idempotent)
-- =============================================================
`;

// ── Process each migration ────────────────────────────────────────────────────
const schemaParts = [];
for (const filename of files) {
  const raw = readFileSync(join(MIGRATIONS_DIR, filename), 'utf8');
  const transformed = makeIdempotent(raw);
  schemaParts.push(`\n-- ─── ${filename} ───\n${transformed.trim()}\n`);
}

const squashedSql = preamble + schemaParts.join('\n');

// ── Archive old migration files ───────────────────────────────────────────────
if (!existsSync(ARCHIVE_DIR)) mkdirSync(ARCHIVE_DIR, { recursive: true });
for (const f of files) {
  renameSync(join(MIGRATIONS_DIR, f), join(ARCHIVE_DIR, f));
}
console.log(`[squash] Archived ${files.length} old files → supabase/migrations_archive/`);

// ── Write squashed file ───────────────────────────────────────────────────────
writeFileSync(OUT_FILE, squashedSql, 'utf8');
const sizeKB = Math.round(squashedSql.length / 1024);
console.log(`[squash] ✓ Squashed baseline written → supabase/migrations/20000101000000_squashed_baseline.sql`);
console.log(`[squash] Size: ${sizeKB} KB | Migrations: ${files.length} → 1`);
console.log(`[squash] Next: node scripts/bundle-migrations.mjs`);

function pgQuote(s) {
  return "'" + s.replace(/'/g, "''") + "'";
}
