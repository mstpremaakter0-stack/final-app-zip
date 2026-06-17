// Bundles all SQL migrations + critical seeds into a single JSON file
// that the backend-migrator edge function can read at runtime.
//
// Run automatically via `prebuild` script in package.json.
//
// Output: supabase/functions/backend-migrator/migrations.json
//   { generatedAt, count, files: [{ filename, sql, checksum }] }

import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations');
const OUT_DIR = join(ROOT, 'supabase', 'functions', 'backend-migrator');
const OUT_FILE = join(OUT_DIR, 'migrations.json');

if (!existsSync(MIGRATIONS_DIR)) {
  console.error('[bundle-migrations] No migrations directory found, skipping');
  process.exit(0);
}

const files = readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort(); // lexicographic = chronological for YYYYMMDDHHMMSS_*.sql

const bundled = files.map((filename) => {
  const sql = readFileSync(join(MIGRATIONS_DIR, filename), 'utf8');
  const checksum = createHash('sha256').update(sql).digest('hex').slice(0, 16);
  return { filename, sql, checksum };
});

if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

const payload = {
  generatedAt: new Date().toISOString(),
  count: bundled.length,
  files: bundled,
};

writeFileSync(OUT_FILE, JSON.stringify(payload));
console.log(`[bundle-migrations] Bundled ${bundled.length} migrations → ${OUT_FILE}`);
