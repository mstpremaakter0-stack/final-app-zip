#!/usr/bin/env node
/**
 * CI guard: fail the build if any component rendered (transitively) by
 * src/pages/owner/Dashboard.tsx receives a `ref={...}` prop while being
 * defined as a plain function component (i.e. NOT wrapped in
 * React.forwardRef). This is exactly the situation that produces the
 * React runtime warning:
 *
 *   "Warning: Function components cannot be given refs.
 *    Attempts to access this ref will fail."
 *
 * The check is intentionally conservative — it only flags components
 * that are:
 *   1. Rendered somewhere in the Dashboard import graph,
 *   2. Defined as a plain function/const component (no forwardRef), and
 *   3. Receive a literal `ref={...}` prop at any call site in that graph.
 *
 * Exits with code 1 on violations so CI fails.
 */

import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, resolve, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, "..");
const entry = resolve(projectRoot, "src/pages/owner/Dashboard.tsx");

const EXTS = [".tsx", ".ts", ".jsx", ".js"];

/** Resolve an import specifier to an absolute path inside the repo, or null. */
function resolveImport(spec, fromFile) {
  if (!spec) return null;
  let basePath;
  if (spec.startsWith("@/")) {
    basePath = resolve(projectRoot, "src", spec.slice(2));
  } else if (spec.startsWith(".") || spec.startsWith("/")) {
    basePath = resolve(dirname(fromFile), spec);
  } else {
    // bare module — skip (node_modules)
    return null;
  }
  for (const ext of ["", ...EXTS]) {
    const p = basePath + ext;
    if (existsSync(p) && statSync(p).isFile()) return p;
  }
  for (const ext of EXTS) {
    const p = join(basePath, "index" + ext);
    if (existsSync(p) && statSync(p).isFile()) return p;
  }
  return null;
}

/** Walk the local import graph starting at `entry`. */
function collectGraph(entryFile) {
  const visited = new Set();
  const stack = [entryFile];
  while (stack.length) {
    const file = stack.pop();
    if (visited.has(file)) continue;
    visited.add(file);
    let src;
    try {
      src = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const importRe = /import\s+(?:[^'"]+?\s+from\s+)?["']([^"']+)["']/g;
    let m;
    while ((m = importRe.exec(src))) {
      const resolved = resolveImport(m[1], file);
      if (resolved && !visited.has(resolved)) stack.push(resolved);
    }
  }
  return [...visited];
}

/**
 * From a file's source, collect:
 *  - components defined locally that are NOT forwardRef-wrapped (`plain`)
 *  - components defined locally that ARE forwardRef-wrapped (`safe`)
 *
 * Heuristic: any PascalCase identifier introduced via `const|let|var Name =`
 * or `function Name(` is treated as a component. It is `safe` if the next
 * ~120 chars after `=` mention `forwardRef`; otherwise it is `plain`.
 */
function classifyComponents(src) {
  const safe = new Set();
  const plain = new Set();

  // Only top-level declarations (no leading whitespace) — this avoids
  // matching local aliases like `const Comp = asChild ? Slot : "button"`
  // inside another component's body.
  // Match `[export] (const|let|var) Name [: type] =` then sniff just the
  // rest of that line for `forwardRef`. Using `[^\n]*` (instead of a wide
  // `[\s\S]{0,160}` window) avoids the regex engine consuming subsequent
  // declarations and silently skipping them.
  const constRe =
    /^(?:export\s+)?(?:const|let|var)\s+([A-Z][A-Za-z0-9_]*)\s*(?::[^=\n]+)?=([^\n]*)/gm;
  let m;
  while ((m = constRe.exec(src))) {
    const name = m[1];
    const tail = m[2];
    if (/\bforwardRef\b/.test(tail)) safe.add(name);
    else plain.add(name);
  }

  const fnRe = /^(?:export\s+(?:default\s+)?)?function\s+([A-Z][A-Za-z0-9_]*)\s*\(/gm;
  while ((m = fnRe.exec(src))) {
    if (!safe.has(m[1])) plain.add(m[1]);
  }

  return { safe, plain };
}

/**
 * Find JSX usages of a component name with a `ref={...}` prop.
 * Returns an array of { line, snippet }.
 */
function findRefUsages(src, name) {
  // Match opening tag: <Name ... ref={...} ...>  (props order arbitrary)
  // We look for `<Name` followed by (non-`>` chars including whitespace/newlines)
  // that contain ` ref={` before the tag closes.
  const re = new RegExp(`<${name}\\b([^>]*?)\\bref=\\{`, "g");
  const hits = [];
  let m;
  while ((m = re.exec(src))) {
    const idx = m.index;
    const upto = src.slice(0, idx);
    const line = upto.split("\n").length;
    const lineStart = upto.lastIndexOf("\n") + 1;
    const lineEnd = src.indexOf("\n", idx);
    const snippet = src.slice(lineStart, lineEnd === -1 ? src.length : lineEnd).trim();
    hits.push({ line, snippet });
  }
  return hits;
}

const files = collectGraph(entry);

// First pass: classify every component defined in the graph.
const safeAll = new Set();
const plainAll = new Map(); // name -> defining file
for (const file of files) {
  const src = readFileSync(file, "utf8");
  const { safe, plain } = classifyComponents(src);
  for (const n of safe) safeAll.add(n);
  for (const n of plain) {
    if (!safeAll.has(n) && !plainAll.has(n)) plainAll.set(n, file);
  }
}
// A name marked safe anywhere wins.
for (const n of safeAll) plainAll.delete(n);

// Second pass: scan every file in the graph for `<Plain ref={...}>` usages.
const violations = [];
for (const file of files) {
  const src = readFileSync(file, "utf8");
  for (const [name, defFile] of plainAll) {
    const hits = findRefUsages(src, name);
    for (const h of hits) {
      violations.push({
        component: name,
        definedIn: defFile.replace(projectRoot + "/", ""),
        usedIn: file.replace(projectRoot + "/", ""),
        line: h.line,
        snippet: h.snippet,
      });
    }
  }
}

const header =
  "Dashboard ref-warning scan (src/pages/owner/Dashboard.tsx and its import graph)";
console.log(`\n${header}`);
console.log("-".repeat(header.length));
console.log(`Files scanned: ${files.length}`);
console.log(`Plain function components: ${plainAll.size}`);
console.log(`forwardRef-wrapped components: ${safeAll.size}`);

if (violations.length > 0) {
  console.error(
    `\n❌ Found ${violations.length} ref-on-function-component usage(s) — these will trigger:`
  );
  console.error(
    `   "Warning: Function components cannot be given refs. Attempts to access this ref will fail."\n`
  );
  for (const v of violations) {
    console.error(`  • <${v.component} ref={...}>`);
    console.error(`      used in : ${v.usedIn}:${v.line}`);
    console.error(`      defined : ${v.definedIn}  (no React.forwardRef)`);
    console.error(`      snippet : ${v.snippet}`);
    console.error("");
  }
  console.error(
    "Fix: wrap the component definition with React.forwardRef, or remove the ref prop."
  );
  process.exit(1);
}

console.log("\n✅ No ref-on-function-component issues detected in the Dashboard graph.\n");
