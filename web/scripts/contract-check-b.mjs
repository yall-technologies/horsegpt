// Contract check (wave 0, part B): every database call in the files below must match the real backend.
// For each .rpc("fn", { args }) / call("fn", { args }) and each .from("table") chain it checks, against a Postgres
// that has supabase/test/auth_stub.sql and every file in supabase/migrations applied:
//   * the function exists in schema horsegpt, some overload takes exactly-or-fewer of the argument names given
//     (every name passed exists, every argument without a default is passed), and the calling role may run it
//     (authenticated, or service_role when the client variable is `svc`);
//   * the table or view exists in horsegpt, the calling role may select / insert / update / delete it, and every
//     column named in select(), filters, order(), insert/update/upsert objects exists.
// Names the screens need but the backend does not have yet are in ALLOW below, each with the reason; the screens
// show "not switched on yet" for them. Anything else that does not match fails the check.
//
// Run: DATABASE_URL=postgres://postgres@/w0b?host=/tmp/pg&port=5544 node scripts/contract-check-b.mjs
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FILES = [
  "lib/data/barn.ts", "lib/data/barn-team.ts", "lib/data/health.ts", "lib/data/money.ts", "lib/data/people.ts", "lib/data/page-people.ts", "lib/data/page-people-shared.ts", "lib/data/community.ts", "src/features/admin-support/server/admin.ts", "src/features/admin-support/server/admin-moderation.ts",
  "src/features/admin-support/server/admin-quality.ts", "lib/data/invoices.ts", "lib/data/vet.ts", "src/features/plans-billing/services/apply-barn-invoice-payment.ts", "src/features/admin-support/server/support.ts", "lib/data/social.ts", "lib/data/social-actions.ts", "lib/data/messages.ts",
];
const DIRS = ["app/api/cron", "app/(app)/money", "app/(app)/care/[horseId]/report", "app/api/claims", "app/api/community", "app/api/posts", "app/api/billing", "app/api/stripe/webhook", "src/features/plans-billing/services", "src/features/admin-support/services", "src/features/admin-studio/services"];

// Names the screens call that the backend does not have: none now (migration 20261216230000_horsegpt_screen_gaps.sql added them).
// Add a name here only with the reason, and say so in the report.
const ALLOW = { rpc: {}, table: {} };

const SKIP_TABLES = new Set(["records", "photos", "post-media", "dm-media", "result-files"]); // storage buckets

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), "utf8"); }
function walk(dir) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? walk(path.join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [path.join(dir, d.name)] : []);
}

// Balanced {...} or (...) starting at s[i].
function balanced(s, i) {
  const open = s[i], close = open === "{" ? "}" : open === "(" ? ")" : "]";
  let depth = 0, q = null;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (q) { if (c === "\\") { j++; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === "`") { q = c; continue; }
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") { depth--; if (depth === 0 && c === close) return s.slice(i, j + 1); }
  }
  return s.slice(i);
}
// Top-level keys of an object literal; spread => null (unknown).
function keysOf(obj) {
  const inner = obj.slice(1, -1);
  const keys = [];
  let depth = 0, q = null, tok = "", spread = false;
  const flush = () => {
    const t = tok.trim();
    if (t.startsWith("...")) spread = true;
    else { const m = /^["']?([A-Za-z_$][\w$]*)["']?\s*(:|$)/.exec(t); if (m) keys.push(m[1]); }
    tok = "";
  };
  for (let j = 0; j < inner.length; j++) {
    const c = inner[j];
    if (q) { tok += c; if (c === "\\") { tok += inner[++j]; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === "`") { q = c; tok += c; continue; }
    if ("{([".includes(c)) depth++;
    if ("})]".includes(c)) depth--;
    if (c === "," && depth === 0) { flush(); continue; }
    tok += c;
  }
  flush();
  return { keys, spread };
}

function selectCols(list) {
  const out = { cols: [], embeds: [] };
  let depth = 0, tok = "";
  const push = () => {
    const t = tok.trim(); tok = "";
    if (t === "*") { out.star = true; return; }
    if (!t || t === "count" || t === "count()") return; // PostgREST aggregate
    const emb = /^(?:\w+:)?(\w+)(?:!\w+)?\((.*)\)$/s.exec(t);
    if (emb) { out.embeds.push({ table: emb[1], ...selectCols(emb[2]) }); return; }
    const m = /^(?:\w+:)?(\w+)(?:::\w+)?$/.exec(t);
    if (m) out.cols.push(m[1]);
  };
  for (const c of list) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && depth === 0) { push(); continue; }
    tok += c;
  }
  push();
  return out;
}

// String constants a file can use in .select(NAME): its own, plus ones it imports by name from a relative file (split files).
// A constant may be one string or strings joined with +.
const STR_CONST = /const\s+([A-Z_][A-Z0-9_]*)\s*=\s*((?:["'`][^"'`]*["'`]\s*\+?\s*)+)/g;
function ownConsts(src) {
  return Object.fromEntries([...src.matchAll(STR_CONST)].map((x) => [x[1], [...x[2].matchAll(/["'`]([^"'`]*)["'`]/g)].map((y) => y[1]).join("")]));
}
function constsOf(src, rel) {
  const out = {};
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](\.{1,2}\/[^"']+)["']/g)) {
    const names = new Set(m[1].split(",").map((n) => n.replace(/^\s*type\s+/, "").trim()).filter(Boolean));
    const base = path.join(path.dirname(rel), m[2]);
    const file = [".ts", ".tsx", ".mjs", ""].map((e) => base + e).find((f) => fs.existsSync(path.join(ROOT, f)));
    if (!file) continue;
    for (const [k, v] of Object.entries(ownConsts(read(file)))) if (names.has(k)) out[k] = v;
  }
  return { ...out, ...ownConsts(src) };
}

const problemsEarly = [];
function scan(rel) {
  const src = read(rel).replace(/^\s*\/\/.*$/gm, (m) => " ".repeat(m.length)); // ignore whole-line comments
  const calls = [];
  const line = (i) => src.slice(0, i).split("\n").length;
  for (const m of src.matchAll(/(\w+)?\s*\.rpc\(\s*["'`](\w+)["'`]\s*(,\s*)?|\bcall(?:<[^>()]*>)?\(\s*["'`](\w+)["'`]\s*(,\s*)?/g)) {
    const name = m[2] ?? m[4];
    const role = m[1] === "svc" ? "service_role" : "authenticated";
    const after = m.index + m[0].length;
    let args = { keys: [], spread: false };
    if ((m[3] ?? m[5]) && src[after] === "{") args = keysOf(balanced(src, after));
    calls.push({ kind: "rpc", name, role, args, line: line(m.index), rel });
  }
  for (const m of src.matchAll(/(\w+)?(\s*)\.from\(\s*["'`](\w+)["'`]\s*\)/g)) {
    const before = src.slice(Math.max(0, m.index - 12), m.index + (m[1]?.length ?? 0));
    if (/storage\s*$/.test(before) || m[1] === "storage") continue;
    const name = m[3];
    if (SKIP_TABLES.has(name)) continue;
    const role = m[1] === "svc" ? "service_role" : "authenticated";
    let seg = src.slice(m.index + m[0].length, m.index + m[0].length + 1200);
    const cut = seg.search(/;|\.from\(|\.rpc\(|\n\s*\n/);
    if (cut >= 0) seg = seg.slice(0, cut);
    const c = { kind: "table", name, role, line: line(m.index), rel, select: null, filters: [], write: null, writeKeys: [], spread: false };
    const sel = /\.select\(\s*["'`]([^"'`]*)["'`]/.exec(seg);
    const selConst = /\.select\(\s*([A-Z_][A-Z0-9_]*)\s*[,)]/.exec(seg);
    const consts = constsOf(src, rel);
    if (sel) c.select = selectCols(sel[1]);
    else if (selConst && consts[selConst[1]] != null) c.select = selectCols(consts[selConst[1]]);
    else if (selConst) problemsEarly.push(`${rel}:${line(m.index)} table ${name}: select(${selConst[1]}) is not a string constant in this file`);
    else if (/\.select\(/.test(seg)) c.select = { cols: [], embeds: [] };
    for (const f of seg.matchAll(/\.(eq|neq|in|is|gt|gte|lt|lte|ilike|like|order|not|contains|overlaps)\(\s*["'`](\w+)["'`]/g)) c.filters.push(f[2]);
    for (const f of seg.matchAll(/\.or\(\s*[`"']([^`"']*)[`"']/g)) for (const part of f[1].split(",")) { const k = /^(\w+)\./.exec(part.trim()); if (k) c.filters.push(k[1]); }
    const w = /\.(insert|update|upsert)\(\s*(\{|\[)?/.exec(seg);
    if (w) {
      c.write = w[1] === "upsert" ? "insert" : w[1];
      const at = w.index + w[0].length - 1;
      if (w[2] === "{") { const k = keysOf(balanced(seg, at)); c.writeKeys = k.keys; c.spread = k.spread; }
      else if (w[2] === "[") { const inner = balanced(seg, at); const o = inner.indexOf("{"); if (o >= 0) { const k = keysOf(balanced(inner, o)); c.writeKeys = k.keys; c.spread = k.spread; } }
    }
    if (/\.delete\(/.test(seg)) c.write = c.write ?? "delete";
    calls.push(c);
  }
  return calls;
}

const url = process.env.DATABASE_URL ?? "postgres://postgres@localhost/w0b?host=/tmp/pg&port=5544";
const client = new pg.Client({ connectionString: url });
await client.connect();

const fns = new Map();
for (const r of (await client.query(`
  select p.proname, coalesce(p.proargnames, '{}') as names, p.pronargs, p.pronargdefaults, p.proargmodes,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_x, has_function_privilege('service_role', p.oid, 'EXECUTE') as svc_x
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'horsegpt'`)).rows) {
  const modes = r.proargmodes == null ? null : Array.isArray(r.proargmodes) ? r.proargmodes : String(r.proargmodes).replace(/[{}]/g, "").split(",");
  const ins = r.names.filter((_, i) => !modes || ["i", "b", "v"].includes(modes[i])).slice(0, r.pronargs);
  const required = ins.slice(0, r.pronargs - r.pronargdefaults);
  (fns.get(r.proname) ?? fns.set(r.proname, []).get(r.proname)).push({ ins, required, auth: r.auth_x, svc: r.svc_x });
}
const rels = new Map();
for (const r of (await client.query(`
  select c.relname, c.oid, array_agg(a.attname order by a.attnum) as cols
  from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  where n.nspname = 'horsegpt' and c.relkind in ('r', 'v', 'm') group by c.relname, c.oid`)).rows) rels.set(r.relname, r);
async function priv(role, table, how, col) {
  const q = col
    ? await client.query("select has_column_privilege($1, $2, $3, $4) ok", [role, `horsegpt.${table}`, col, how])
    : await client.query("select has_table_privilege($1, $2, $3) ok", [role, `horsegpt.${table}`, how]);
  return q.rows[0].ok;
}

const files = [...FILES, ...DIRS.flatMap(walk)];
const problems = [], allowed = [], ok = [];
const scanned = files.map((rel) => [rel, scan(rel)]);
problems.push(...problemsEarly);
for (const [, calls] of scanned) {
  for (const c of calls) {
    const where = `${c.rel}:${c.line}`;
    if (c.kind === "rpc") {
      const list = fns.get(c.name);
      if (!list) { (ALLOW.rpc[c.name] ? allowed : problems).push(`${where} rpc ${c.name}: not in the backend${ALLOW.rpc[c.name] ? ` (allowed: ${ALLOW.rpc[c.name]})` : ""}`); continue; }
      const fit = list.find((f) => (c.args.spread || c.args.keys.every((k) => f.ins.includes(k))) && f.required.every((k) => c.args.keys.includes(k) || c.args.spread));
      if (!fit) { problems.push(`${where} rpc ${c.name}(${c.args.keys.join(", ")}): arguments do not match ${list.map((f) => `(${f.ins.join(", ")})`).join(" or ")}`); continue; }
      if (c.args.spread) problems.push(`${where} rpc ${c.name}: arguments use a spread; write them out so they can be checked`);
      if (!(c.role === "service_role" ? fit.svc : fit.auth)) { problems.push(`${where} rpc ${c.name}: ${c.role} may not run it`); continue; }
      ok.push(`${where} rpc ${c.name}(${c.args.keys.join(", ")}) as ${c.role}`);
    } else {
      const t = rels.get(c.name);
      if (!t) { (ALLOW.table[c.name] ? allowed : problems).push(`${where} table ${c.name}: not in the backend${ALLOW.table[c.name] ? ` (allowed: ${ALLOW.table[c.name]})` : ""}`); continue; }
      const bad = [];
      const cols = [...(c.select?.cols ?? []), ...c.filters];
      for (const col of cols) if (!t.cols.includes(col)) bad.push(`column ${col} missing`);
      for (const e of c.select?.embeds ?? []) {
        const et = rels.get(e.table);
        if (!et) bad.push(`embedded ${e.table} missing`);
        else for (const col of e.cols) if (!et.cols.includes(col)) bad.push(`embedded ${e.table}.${col} missing`);
      }
      // A select that names its columns needs read on those columns only (some tables keep a column private,
      // e.g. a horse's place); "*", no list, or a read with no select needs read on the whole table.
      const named = c.select && !c.select.star && c.select.cols.length > 0;
      if (named) {
        for (const col of new Set(cols)) if (t.cols.includes(col) && !(await priv(c.role, c.name, "SELECT", col))) bad.push(`${c.role} may not select ${col}`);
      } else if ((c.select || !c.write) && !(await priv(c.role, c.name, "SELECT"))) bad.push(`${c.role} may not select`);
      if (c.write === "delete" && !(await priv(c.role, c.name, "DELETE"))) bad.push(`${c.role} may not delete`);
      if (c.write === "insert" || c.write === "update") {
        const how = c.write.toUpperCase();
        if (c.spread) bad.push(`${c.write} object uses a spread; write the columns out`);
        for (const k of c.writeKeys) {
          if (!t.cols.includes(k)) bad.push(`column ${k} missing`);
          else if (!(await priv(c.role, c.name, how, k))) bad.push(`${c.role} may not ${c.write} ${k}`);
        }
      }
      if (bad.length) problems.push(`${where} table ${c.name}: ${bad.join("; ")}`);
      else ok.push(`${where} table ${c.name}${c.write ? ` ${c.write}` : ""} [${cols.join(",")}${c.writeKeys.length ? ` | ${c.writeKeys.join(",")}` : ""}] as ${c.role}`);
    }
  }
}
await client.end();

if (process.argv.includes("--verbose")) { console.log("Matches:"); for (const l of ok) console.log("  ok   " + l); }
console.log(`Checked ${files.length} files: ${ok.length} calls match the backend, ${allowed.length} left as "not switched on yet", ${problems.length} problems.`);
for (const l of allowed) console.log("  allow " + l);
for (const l of problems) console.log("  FAIL " + l);
process.exit(problems.length ? 1 : 0);
