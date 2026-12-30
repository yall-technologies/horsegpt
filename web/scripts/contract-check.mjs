// Contract check: every database name the app code uses must exist in the real schema.
//
// Reads web/lib and web/app, finds each supabase call with a fixed name:
//   .rpc("fn", { p_a: .. })       -> horsegpt.fn exists, every argument name is a parameter, no required parameter is left out
//   .from("table") chain           -> horsegpt.table (or view) exists; columns in .select("a,b"), filters
//                                     (.eq/.in/.is/.order/...) and .insert/.update/.upsert keys exist on it
//   .storage.from("bucket")        -> the storage bucket exists
// and fails, listing every mismatch, when one doesn't.
//
// Usage: DATABASE_URL=postgres://.../db [APPLY_MIGRATIONS=1] node scripts/contract-check.mjs
//   APPLY_MIGRATIONS=1 loads supabase/test/auth_stub.sql and every migration first (use an empty database).
//   CONTRACT_ALL=1 also fails on files listed in PENDING below.
import pg from "pg";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SCHEMA = "horsegpt";

// Files another thread is rewiring. Their mismatches are listed as "pending" and don't fail the check
// (CONTRACT_ALL=1 makes them fail). Remove a file from this list once it is rewired.
const PENDING = new Set([]);
// Backend gaps the screens already handle as "not switched on yet" (same list as ALLOW in contract-check-b.mjs).
// Missing names in this set are reported as known gaps, not failures. Remove a name once the backend adds it.
// invite_phone_ok(p_code, p_phone): phone sign-up (Admin switch phone_signin) asks it whether an invite is for that cell number; the screen says "not switched
// on yet" until the backend adds it (and a phone SMS provider). Everything else the screens call exists in supabase/migrations.
const KNOWN_GAPS = new Set(["invite_phone_ok"]);


const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();
if (process.env.APPLY_MIGRATIONS === "1") {
  await db.query(readFileSync(join(ROOT, "supabase/test/auth_stub.sql"), "utf8"));
  const dir = join(ROOT, "supabase/migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) await db.query(readFileSync(join(dir, f), "utf8"));
}

// ---------------------------------------------------------------- what the database has
const rels = new Map(); // name -> Set(columns)
for (const r of (await db.query(
  `select c.relname, a.attname from pg_class c join pg_namespace n on n.oid = c.relnamespace
   join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
   where n.nspname = $1 and c.relkind in ('r','v','m','p','f')`, [SCHEMA])).rows) {
  if (!rels.has(r.relname)) rels.set(r.relname, new Set());
  rels.get(r.relname).add(r.attname);
}
const fns = new Map(); // name -> [{ params: [], required: Set }]
for (const r of (await db.query(
  `select p.proname, p.pronargs, p.pronargdefaults, p.proargnames, p.proargmodes::text[] as modes
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = $1 and p.prokind = 'f'`, [SCHEMA])).rows) {
  const names = r.proargnames ?? [];
  const modes = r.modes ?? names.map(() => "i");
  const inputs = names.filter((_, i) => ["i", "b", "v"].includes(modes[i] ?? "i"));
  const required = new Set(inputs.slice(0, r.pronargs - r.pronargdefaults));
  if (!fns.has(r.proname)) fns.set(r.proname, []);
  fns.get(r.proname).push({ params: inputs, required });
}
// What the signed-in role may do (column privileges include table-wide grants).
const colPriv = new Map(); // "table.col" -> Set("SELECT"|"INSERT"|"UPDATE")
for (const r of (await db.query(
  `select c.relname, a.attname, p.priv from pg_class c join pg_namespace n on n.oid = c.relnamespace
   join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
   cross join (values ('SELECT'), ('INSERT'), ('UPDATE')) p(priv)
   where n.nspname = $1 and c.relkind in ('r','v','m','p','f') and has_column_privilege('authenticated', c.oid, a.attnum, p.priv)`, [SCHEMA])).rows) {
  const k = `${r.relname}.${r.attname}`;
  if (!colPriv.has(k)) colPriv.set(k, new Set());
  colPriv.get(k).add(r.priv);
}
const tablePriv = new Map(); // table -> Set("DELETE"...)
for (const r of (await db.query(
  `select c.relname, p.priv from pg_class c join pg_namespace n on n.oid = c.relnamespace
   cross join (values ('DELETE'), ('SELECT')) p(priv)
   where n.nspname = $1 and c.relkind in ('r','v','m','p','f') and has_table_privilege('authenticated', c.oid, p.priv)`, [SCHEMA])).rows) {
  if (!tablePriv.has(r.relname)) tablePriv.set(r.relname, new Set());
  tablePriv.get(r.relname).add(r.priv);
}
const memberCanRun = new Set((await db.query(
  `select distinct p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = $1 and (has_function_privilege('authenticated', p.oid, 'EXECUTE') or has_function_privilege('anon', p.oid, 'EXECUTE'))`, [SCHEMA])).rows.map((r) => r.proname));
const buckets = new Set((await db.query(`select id from storage.buckets`).catch(() => ({ rows: [] }))).rows.map((r) => r.id));
await db.end();

// ---------------------------------------------------------------- reading the code
function* files(dir) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(ts|tsx)$/.test(name)) yield p;
  }
}

// Index just past the string/template/comment starting at i (src[i] is the opener).
function skipString(src, i) {
  const q = src[i];
  for (let j = i + 1; j < src.length; j++) {
    if (src[j] === "\\") { j++; continue; }
    if (q === "`" && src[j] === "$" && src[j + 1] === "{") { j = matchClose(src, j + 1) ; continue; }
    if (src[j] === q) return j + 1;
  }
  return src.length;
}
// src[i] is an opening bracket; returns the index of its partner.
function matchClose(src, i) {
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === '"' || c === "'" || c === "`") { j = skipString(src, j) - 1; continue; }
    if (c === "/" && src[j + 1] === "/") { j = src.indexOf("\n", j); if (j < 0) return src.length; continue; }
    if (c === "/" && src[j + 1] === "*") { j = src.indexOf("*/", j) + 1; continue; }
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) { depth--; if (depth === 0) return j; }
  }
  return src.length;
}
// Split the text inside brackets on top-level commas.
function splitTop(s) {
  const out = []; let depth = 0; let start = 0;
  for (let j = 0; j < s.length; j++) {
    const c = s[j];
    if (c === '"' || c === "'" || c === "`") { j = skipString(s, j) - 1; continue; }
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "," && depth === 0) { out.push(s.slice(start, j)); start = j + 1; }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim()).filter(Boolean);
}
const literal = (s) => { const m = /^\s*(["'`])([^"'`$]*)\1\s*$/.exec(s ?? ""); return m ? m[2] : null; };
// Top-level keys of the first object literal in s, or null when there is none (a variable was passed).
function objectKeys(s) {
  const i = s.indexOf("{");
  if (i < 0) return null;
  const body = s.slice(i + 1, matchClose(s, i));
  const keys = [];
  for (const part of splitTop(body)) {
    if (part.startsWith("...")) continue;
    const m = /^(?:["']?)([A-Za-z_][A-Za-z0-9_]*)(?:["']?)\s*(?::|$)/.exec(part);
    if (m) keys.push(m[1]);
  }
  return keys;
}
// The method chain that follows a call ending at `end`: [{ name, args }].
function chainAfter(src, end) {
  const out = [];
  let j = end + 1;
  for (;;) {
    const m = /^\s*\.\s*([A-Za-z_]+)\s*(?:<[^>()]*>)?\s*\(/.exec(src.slice(j, j + 200));
    if (!m) break;
    const open = j + m[0].length - 1;
    const close = matchClose(src, open);
    out.push({ name: m[1], args: splitTop(src.slice(open + 1, close)) });
    j = close + 1;
  }
  return out;
}
function selectColumns(s) {
  const cols = []; const embeds = [];
  for (let part of splitTop(s.replace(/\s+/g, ""))) {
    if (part === "*" || part === "") continue;
    const colon = part.indexOf(":");
    if (colon >= 0 && colon < (part.indexOf("(") < 0 ? Infinity : part.indexOf("("))) part = part.slice(colon + 1);
    const paren = part.indexOf("(");
    if (paren >= 0) {
      const inner = selectColumns(part.slice(paren + 1, part.lastIndexOf(")")));
      embeds.push({ name: part.slice(0, paren).replace(/!.*/, ""), ...inner });
      continue;
    }
    cols.push(part.replace(/::.*/, "").replace(/->.*/, ""));
  }
  return { cols, embeds };
}

const FILTERS = new Set(["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "is", "in", "contains", "containedBy", "not", "order", "textSearch", "overlaps"]);
const problems = []; // { file, line, msg }
const seen = { rpc: new Set(), table: new Set(), bucket: new Set() };

for (const path of [...files(join(ROOT, "lib")), ...files(join(ROOT, "app")), ...files(join(ROOT, "src/features/admin-support")), ...files(join(ROOT, "src/features/admin-studio"))]) {
  const file = relative(ROOT, path);
  const src = readFileSync(path, "utf8");
  // Files that use the service key (lib/supabase/service) are not limited by the member's grants.
  const service = /supabase\/service/.test(src);
  // String constants in the file (const COLS = "a,b"), so .select(COLS) is checked too.
  const consts = new Map([...src.matchAll(/const\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(["'`])([^"'`$]*)\2\s*;/g)].map((x) => [x[1], x[3]]));
  const textOf = (a) => literal(a) ?? (a && consts.has(a.trim()) ? consts.get(a.trim()) : null);
  const lineOf = (i) => src.slice(0, i).split("\n").length;
  const re = /\.\s*(rpc|from)\s*(?:<[^>()]*>)?\s*\(/g;
  let m;
  while ((m = re.exec(src))) {
    const open = m.index + m[0].length - 1;
    const close = matchClose(src, open);
    const args = splitTop(src.slice(open + 1, close));
    const name = literal(args[0]);
    if (!name) continue; // dynamic name: can't check
    const at = { file, line: lineOf(m.index) };
    const bad = (msg) => problems.push({ ...at, msg });
    const before = src.slice(Math.max(0, m.index - 40), m.index);
    if (m[1] === "from" && /storage\s*$/.test(before)) {
      seen.bucket.add(name);
      if (!buckets.has(name)) bad(`storage bucket "${name}" does not exist`);
      continue;
    }
    if (m[1] === "rpc") {
      seen.rpc.add(name);
      const overloads = fns.get(name);
      if (!overloads) { bad(`function ${SCHEMA}.${name}() does not exist`); continue; }
      const keys = args[1] ? objectKeys(args[1]) : [];
      if (keys === null) continue; // arguments passed as a variable
      const fits = overloads.some((o) => keys.every((k) => o.params.includes(k)) && [...o.required].every((r) => keys.includes(r)));
      if (!fits) {
        const sigs = overloads.map((o) => `(${o.params.map((p) => (o.required.has(p) ? p : `${p}?`)).join(", ")})`).join(" or ");
        bad(`${name}({ ${keys.join(", ")} }) does not match ${SCHEMA}.${name}${sigs}`);
      }
      if (!service && !memberCanRun.has(name)) bad(`${SCHEMA}.${name}() is not callable by signed-in members (no execute grant)`);
      continue;
    }
    // table or view
    seen.table.add(name);
    const cols = rels.get(name);
    if (!cols) { bad(`table or view ${SCHEMA}.${name} does not exist`); continue; }
    for (const c of chainAfter(src, close)) {
      const check = (path, how, priv = "SELECT") => {
        const col = path?.replace(/->.*/, ""); // "details->>result" reads inside the column "details", as in a select
        if (!col || col.includes(".")) return;
        if (!cols.has(col)) bad(`${name}.${col} does not exist (${how})`);
        else if (!service && !colPriv.get(`${name}.${col}`)?.has(priv)) bad(`members have no ${priv} grant on ${name}.${col} (${how})`);
      };
      if (c.name === "select" && textOf(c.args[0]) !== null) {
        const { cols: sc, embeds } = selectColumns(textOf(c.args[0]));
        sc.forEach((x) => check(x, "select"));
        const checkEmbeds = (list, parent) => list.forEach((e) => {
          const ec = rels.get(e.name);
          if (!ec) { bad(`embedded ${SCHEMA}.${e.name} in select from ${parent} does not exist`); return; }
          e.cols.filter((x) => x !== "count" && !ec.has(x)).forEach((x) => bad(`${e.name}.${x} does not exist (embedded in ${parent})`));
          checkEmbeds(e.embeds, e.name);
        });
        checkEmbeds(embeds, name);
      } else if (FILTERS.has(c.name)) {
        check(literal(c.args[0]), c.name);
      } else if (["insert", "update", "upsert"].includes(c.name) && c.args[0]) {
        (objectKeys(c.args[0]) ?? []).forEach((k) => check(k, c.name, c.name === "update" ? "UPDATE" : "INSERT"));
        if (c.name === "upsert" && !/ignoreDuplicates:\s*true/.test(c.args[1] ?? "")) (objectKeys(c.args[0]) ?? []).forEach((k) => check(k, "upsert", "UPDATE"));
      } else if (c.name === "delete" && !service && !tablePriv.get(name)?.has("DELETE")) {
        bad(`members have no DELETE grant on ${name}`);
      }
    }
  }
}

// ---------------------------------------------------------------- report
const isGap = (p) => /does not exist/.test(p.msg ?? p.message ?? String(p)) && [...KNOWN_GAPS].some((n) => new RegExp(`horsegpt\\.${n}\\b`).test(p.msg ?? p.message ?? String(p)));
const gaps = problems.filter(isGap);
if (gaps.length) console.log(`known backend gaps (not failures): ${gaps.length}`);
problems.splice(0, problems.length, ...problems.filter((p) => !isGap(p)));
const pending = problems.filter((p) => PENDING.has(p.file));
const real = process.env.CONTRACT_ALL === "1" ? problems : problems.filter((p) => !PENDING.has(p.file));
console.log(`checked ${seen.rpc.size} functions, ${seen.table.size} tables/views, ${seen.bucket.size} buckets used by lib/ and app/`);
if (pending.length && process.env.CONTRACT_ALL !== "1") {
  console.log(`\npending (files another thread is rewiring, not failing): ${pending.length}`);
  for (const p of pending) console.log(`  ${p.file}:${p.line}  ${p.msg}`);
}
if (real.length) {
  console.log(`\nFAIL: ${real.length} mismatch${real.length === 1 ? "" : "es"}`);
  for (const p of real) console.log(`  ${p.file}:${p.line}  ${p.msg}`);
  process.exit(1);
}
console.log("\nok: every checked name, argument and column exists");
