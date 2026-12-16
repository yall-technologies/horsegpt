// Test-only stand-in for the Supabase API (sign-in, the data API and file storage) on top of a REAL Postgres
// that has every migration in supabase/migrations applied. For machines that can't run `supabase start`
// (no Docker, or Docker can't pull the Supabase images). The click-through tests then run against the real
// tables, functions and row security, just without Supabase's own servers. Never used in production.
//
// It speaks the small part of each API the app uses:
//   /auth/v1      sign up, sign in with password, refresh, get / update the user, sign out, password reset (no email)
//   /rest/v1      tables and views (select with embeds and counts, filters, order, limit/offset, insert, update,
//                 upsert, delete) and functions (/rpc/name), run as the caller's role with their sign-in claims,
//                 so row security and grants apply exactly as in Supabase
//   /storage/v1   upload, download, signed links, remove (checked against the storage.objects policies)
//
//   LOCAL_DB_URL=postgresql://postgres@127.0.0.1:55433/horsegpt_e2e node scripts/local-stack.mjs --reset
//   then NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-anon-key
//   and TEST_DATABASE_URL=<LOCAL_DB_URL> for the tests' direct database steps.
//
// --reset drops and re-creates the database, applies supabase/test/auth_stub.sql plus a few auth columns,
// every migration, and the test seed (supabase/seed/e2e_seed.sql). The service key is "local-service-key".
import http from "node:http";
import { createHmac, randomUUID, scryptSync, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DB_URL = process.env.LOCAL_DB_URL ?? "postgresql://postgres@127.0.0.1:55433/horsegpt_e2e";
const PORT = Number(process.env.LOCAL_STACK_PORT ?? 54321);
const SECRET = process.env.LOCAL_JWT_SECRET ?? "local-test-jwt-secret-not-for-production";
const ANON_KEY = process.env.LOCAL_ANON_KEY ?? "local-anon-key";
const SERVICE_KEY = process.env.LOCAL_SERVICE_KEY ?? "local-service-key";
const FILES = process.env.LOCAL_STORAGE_DIR ?? "/tmp/horsegpt-local-storage";
const SCHEMAS = ["public", "horsegpt", "graphql_public"];

// ---------------------------------------------------------------- database set-up
export async function resetDatabase(url = DB_URL, { seed = true } = {}) {
  const u = new URL(url);
  const name = u.pathname.slice(1);
  const admin = new pg.Client({ connectionString: Object.assign(new URL(url), { pathname: "/postgres" }).toString() });
  await admin.connect();
  await admin.query(`select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()`, [name]);
  await admin.query(`drop database if exists "${name}"`);
  await admin.query(`create database "${name}"`);
  await admin.end();
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  await db.query(readFileSync(join(ROOT, "supabase/test/auth_stub.sql"), "utf8"));
  // The auth columns GoTrue keeps that the stub leaves out.
  await db.query(`alter table auth.users add column if not exists encrypted_password text,
    add column if not exists phone text, add column if not exists email_confirmed_at timestamptz,
    add column if not exists last_sign_in_at timestamptz, add column if not exists instance_id uuid, add column if not exists aud text, add column if not exists role text, add column if not exists updated_at timestamptz default now(),
    add column if not exists raw_app_meta_data jsonb default '{"provider":"email","providers":["email"]}'::jsonb`);
  const dir = join(ROOT, "supabase/migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    try { await db.query(readFileSync(join(dir, f), "utf8")); } catch (e) { throw new Error(`${f}: ${e.message}`); }
  }
  // Supabase grants these to the API roles in every project.
  await db.query(`grant usage on schema public, horsegpt to anon, authenticated, service_role;
    grant all on all tables in schema horsegpt to service_role; grant all on all functions in schema horsegpt to service_role;
    grant all on all sequences in schema horsegpt to service_role; grant usage on schema storage to service_role;
    grant all on storage.objects, storage.buckets to service_role; grant select on storage.buckets to anon, authenticated`);
  if (seed && existsSync(join(ROOT, "supabase/seed/e2e_seed.sql"))) await db.query(readFileSync(join(ROOT, "supabase/seed/e2e_seed.sql"), "utf8"));
  await db.end();
  rmSync(FILES, { recursive: true, force: true });
}

// ---------------------------------------------------------------- tokens and passwords
const b64u = (b) => Buffer.from(b).toString("base64url");
function signJwt(payload) {
  const head = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64u(JSON.stringify(payload));
  return `${head}.${body}.${createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url")}`;
}
function verifyJwt(token) {
  const [h, b, s] = String(token).split(".");
  if (!h || !b || !s) return null;
  const want = createHmac("sha256", SECRET).update(`${h}.${b}`).digest();
  const got = Buffer.from(s, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  const p = JSON.parse(Buffer.from(b, "base64url").toString());
  return p.exp && p.exp * 1000 < Date.now() ? null : p;
}
const hashPw = (pw) => { const salt = randomBytes(16); return `scrypt$${salt.toString("hex")}$${scryptSync(pw, salt, 32).toString("hex")}`; };
const checkPw = (pw, stored) => {
  const [, salt, hash] = String(stored ?? "").split("$");
  if (!salt || !hash) return false;
  return timingSafeEqual(scryptSync(pw, Buffer.from(salt, "hex"), 32), Buffer.from(hash, "hex"));
};
const refreshTokens = new Map(); // token -> user id

// ---------------------------------------------------------------- database access
const pool = new pg.Pool({ connectionString: DB_URL, max: 8 });
// Who is calling: the service key, a signed-in member (their token), or anyone (anon).
function callerOf(req) {
  const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1] ?? req.headers.apikey ?? "";
  if (bearer === SERVICE_KEY || req.headers.apikey === SERVICE_KEY && !req.headers.authorization) return { role: "service_role", claims: { role: "service_role" } };
  const claims = bearer && bearer !== ANON_KEY ? verifyJwt(bearer) : null;
  if (claims?.sub) return { role: "authenticated", claims };
  return { role: "anon", claims: { role: "anon" } };
}
async function asCaller(caller, fn, { readOnly = false } = {}) {
  const c = await pool.connect();
  try {
    await c.query(readOnly ? "begin read only" : "begin");
    await c.query(`select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true),
      set_config('search_path', 'horsegpt, public, extensions', true)`, [JSON.stringify(caller.claims), caller.claims.sub ?? ""]);
    await c.query(`set local role ${caller.role}`);
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

// Foreign keys, primary keys and function signatures, read once.
let META = null;
async function meta() {
  if (META) return META;
  const fks = (await pool.query(`
    select con.conname, ns.nspname as schema, cl.relname as tbl, fcl.relname as ftbl,
      array(select a.attname from unnest(con.conkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.n order by k.i)::text[] as cols,
      array(select a.attname from unnest(con.confkey) with ordinality k(n, i) join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.n order by k.i)::text[] as fcols
    from pg_constraint con join pg_class cl on cl.oid = con.conrelid join pg_namespace ns on ns.oid = cl.relnamespace
    join pg_class fcl on fcl.oid = con.confrelid join pg_namespace fns on fns.oid = fcl.relnamespace
    where con.contype = 'f' and ns.nspname = any($1) and fns.nspname = ns.nspname`, [SCHEMAS])).rows;
  const pks = new Map((await pool.query(`
    select ns.nspname || '.' || cl.relname as k, array(select a.attname from unnest(i.indkey) n join pg_attribute a on a.attrelid = cl.oid and a.attnum = n)::text[] as cols
    from pg_index i join pg_class cl on cl.oid = i.indrelid join pg_namespace ns on ns.oid = cl.relnamespace
    where i.indisprimary and ns.nspname = any($1)`, [SCHEMAS])).rows.map((r) => [r.k, r.cols]));
  const cols = new Map();
  for (const r of (await pool.query(`
    select ns.nspname || '.' || cl.relname as k, a.attname from pg_class cl join pg_namespace ns on ns.oid = cl.relnamespace
    join pg_attribute a on a.attrelid = cl.oid and a.attnum > 0 and not a.attisdropped
    where ns.nspname = any($1) and cl.relkind in ('r','v','m','p','f')`, [SCHEMAS])).rows) {
    if (!cols.has(r.k)) cols.set(r.k, new Set());
    cols.get(r.k).add(r.attname);
  }
  const fns = new Map();
  for (const r of (await pool.query(`
    select ns.nspname || '.' || p.proname as k, p.proname, p.pronargs, p.pronargdefaults, p.proretset,
      coalesce(p.proargnames, '{}') as names, coalesce(p.proargmodes::text[], '{}') as modes,
      array(select format_type(t, null) from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) t) as types,
      rt.typtype as rettype, format_type(p.prorettype, null) as retname
    from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace join pg_type rt on rt.oid = p.prorettype
    where ns.nspname = any($1) and p.prokind = 'f'`, [SCHEMAS])).rows) {
    const inputs = r.names.map((n, i) => ({ n, t: r.types[i], m: r.modes[i] ?? "i" })).filter((x) => ["i", "b", "v"].includes(x.m));
    const o = { inputs, required: new Set(inputs.slice(0, r.pronargs - r.pronargdefaults).map((x) => x.n)), set: r.proretset,
      composite: r.rettype === "c" || r.retname === "record" || r.modes.includes("t"), void: r.retname === "void" };
    if (!fns.has(r.k)) fns.set(r.k, []);
    fns.get(r.k).push(o);
  }
  META = { fks, pks, cols, fns };
  return META;
}

// ---------------------------------------------------------------- the data API (PostgREST subset)
class ApiError extends Error {
  constructor(status, code, message, details = null) { super(message); this.status = status; this.code = code; this.details = details; }
}
const ident = (s) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(s)) throw new ApiError(400, "PGRST100", `bad name: ${s}`);
  return `"${s}"`;
};
function splitTop(s, sep = ",") {
  const out = []; let depth = 0; let q = false; let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') q = !q;
    else if (!q && c === "(") depth++;
    else if (!q && c === ")") depth--;
    else if (!q && depth === 0 && c === sep) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim()).filter((x) => x !== "");
}
// select=a,b:c,d::text,emb(x,y),alias:emb!hint(z),rel(count)
function parseSelect(s) {
  return splitTop(s || "*").map((part) => {
    const paren = part.indexOf("(");
    if (paren > 0 && part.endsWith(")")) {
      let head = part.slice(0, paren); let alias = null;
      if (head.includes(":")) [alias, head] = head.split(":");
      const [name, hint] = head.split("!");
      return { embed: name, alias: alias ?? name, hint: hint && hint !== "inner" && hint !== "left" ? hint : null, inner: hint === "inner", items: parseSelect(part.slice(paren + 1, -1)) };
    }
    let alias = null; let rest = part;
    const colon = rest.indexOf(":"); const dcolon = rest.indexOf("::");
    if (colon >= 0 && colon !== dcolon) { alias = rest.slice(0, colon); rest = rest.slice(colon + 1); }
    let cast = null;
    if (rest.includes("::")) [rest, cast] = rest.split("::");
    const json = /^([A-Za-z_][A-Za-z0-9_]*)((?:->>?[A-Za-z0-9_]+)+)$/.exec(rest);
    if (json) {
      const path = [...json[2].matchAll(/(->>?)([A-Za-z0-9_]+)/g)];
      return { col: json[1], json: path, alias: alias ?? path[path.length - 1][2], cast };
    }
    return { col: rest, alias: alias ?? rest, cast };
  });
}
const singular = (t) => t.replace(/ies$/, "y").replace(/sses$/, "ss").replace(/s$/, "");
// How table `child` hangs off `parent`: { one: true } is many-to-one (an object), else one-to-many (an array).
function relation(m, schema, parent, name, hint) {
  const fks = m.fks.filter((f) => f.schema === schema);
  const fit = (f) => !hint || f.conname === hint || f.cols.includes(hint) || f.ftbl === hint || f.tbl === hint;
  let f = fks.find((x) => x.tbl === parent && x.ftbl === name && fit(x));
  if (f) return { table: name, one: true, on: f.cols.map((c, i) => [c, f.fcols[i]]) };
  f = fks.find((x) => x.tbl === name && x.ftbl === parent && fit(x));
  if (f) return { table: name, one: false, on: f.fcols.map((c, i) => [c, f.cols[i]]) };
  f = fks.find((x) => x.tbl === parent && x.cols.length === 1 && x.cols[0] === name); // embed by column name
  if (f) return { table: f.ftbl, one: true, on: [[f.cols[0], f.fcols[0]]] };
  // Views have no keys of their own: guess the usual <thing>_id column.
  const pc = m.cols.get(`${schema}.${parent}`) ?? new Set(); const cc = m.cols.get(`${schema}.${name}`) ?? new Set();
  if (pc.has(`${singular(name)}_id`) && cc.has("id")) return { table: name, one: true, on: [[`${singular(name)}_id`, "id"]] };
  if (cc.has(`${singular(parent)}_id`) && pc.has("id")) return { table: name, one: false, on: [["id", `${singular(parent)}_id`]] };
  throw new ApiError(400, "PGRST200", `Could not find a relationship between '${parent}' and '${name}' in the schema cache`);
}
let aliasNo = 0;
// SQL for one row's JSON object (as a select list) over relation alias `a` of table `table`.
function projection(m, schema, table, a, items) {
  const parts = [];
  for (const it of items) {
    if (it.embed) {
      const rel = relation(m, schema, table, it.embed, it.hint);
      const b = `e${++aliasNo}`;
      const join = rel.on.map(([pcol, ccol]) => `${b}.${ident(ccol)} = ${a}.${ident(pcol)}`).join(" and ");
      if (it.items.length === 1 && it.items[0].col === "count") {
        parts.push(`'${it.alias}', (select json_build_array(json_build_object('count', count(*))) from ${schema}.${ident(rel.table)} ${b} where ${join})`);
        continue;
      }
      const inner = projection(m, schema, rel.table, b, it.items);
      parts.push(rel.one
        ? `'${it.alias}', (select json_build_object(${inner}) from ${schema}.${ident(rel.table)} ${b} where ${join} limit 1)`
        : `'${it.alias}', coalesce((select json_agg(json_build_object(${inner})) from ${schema}.${ident(rel.table)} ${b} where ${join}), '[]'::json)`);
      continue;
    }
    if (it.col === "*") {
      for (const c of m.cols.get(`${schema}.${table}`) ?? []) parts.push(`'${c}', ${a}.${ident(c)}`);
      continue;
    }
    let expr = `${a}.${ident(it.col)}`;
    if (it.json) for (const [, op, key] of it.json) expr = `(${expr} ${op} ${/^\d+$/.test(key) ? key : `'${key}'`})`;
    if (it.cast) expr = `(${expr})::${ident(it.cast)}`;
    parts.push(`'${it.alias.replace(/'/g, "")}', ${expr}`);
  }
  return parts.join(", ") || "'_', null";
}
// Values in in.(a,"b,c") and similar lists.
const listValues = (s) => splitTop(s.replace(/^\(|\)$/g, "")).map((v) => (v.startsWith('"') ? v.slice(1, -1).replace(/\\"/g, '"') : v));
// One filter (col=op.value) to SQL with parameters.
function filterSql(col, expr, a, params) {
  const p = (v) => { params.push(v); return `$${params.length}`; };
  let neg = false; let rest = expr;
  if (rest.startsWith("not.")) { neg = true; rest = rest.slice(4); }
  const dot = rest.indexOf(".");
  let op = rest.slice(0, dot); const val = rest.slice(dot + 1);
  let lang = null;
  const fm = /^(fts|plfts|phfts|wfts)\((\w+)\)$/.exec(op);
  if (fm) { op = fm[1]; lang = fm[2]; }
  const c = /->/.test(col) ? col.replace(/^([A-Za-z_][A-Za-z0-9_]*)/, (x) => `${a}.${ident(x)}`).replace(/(->>?)([A-Za-z0-9_]+)/g, (_, o, k) => ` ${o} '${k}'`) : `${a}.${ident(col)}`;
  const ops = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", cs: "@>", cd: "<@", ov: "&&", sl: "<<", sr: ">>" };
  let sql;
  if (ops[op]) sql = op === "ov" && val.startsWith("(") ? `${c} && ${p(`{${listValues(val).join(",")}}`)}` : `${c} ${ops[op]} ${p(val)}`;
  else if (op === "like" || op === "ilike") sql = `${c} ${op} ${p(val.replace(/\*/g, "%"))}`;
  else if (op === "match" || op === "imatch") sql = `${c} ${op === "match" ? "~" : "~*"} ${p(val)}`;
  else if (op === "is") {
    const v = val.toLowerCase();
    if (!["null", "true", "false", "unknown"].includes(v)) throw new ApiError(400, "PGRST100", `bad is value: ${val}`);
    sql = `${c} is ${v}`;
  } else if (op === "in") sql = `${c} = any(${p(listValues(val))})`;
  else if (["fts", "plfts", "phfts", "wfts"].includes(op)) {
    const f = { fts: "to_tsquery", plfts: "plainto_tsquery", phfts: "phraseto_tsquery", wfts: "websearch_to_tsquery" }[op];
    sql = `${c} @@ ${f}(${lang ? `${p(lang)}::regconfig, ` : ""}${p(val)})`;
  } else throw new ApiError(400, "PGRST100", `operator not supported here: ${op}`);
  return neg ? `not (${sql})` : sql;
}
// or=(a.eq.1,b.is.null,and(c.eq.2,d.gt.3))
function logicSql(kind, body, a, params) {
  const parts = splitTop(body.replace(/^\(|\)$/g, "")).map((t) => {
    const m = /^(not\.)?(and|or)\((.*)\)$/.exec(t);
    if (m) return `${m[1] ? "not " : ""}(${logicSql(m[2], m[3], a, params)})`;
    const dot = t.indexOf(".");
    return filterSql(t.slice(0, dot), t.slice(dot + 1), a, params);
  });
  return parts.join(kind === "or" ? " or " : " and ") || "true";
}
const RESERVED = new Set(["select", "order", "limit", "offset", "columns", "on_conflict"]);
function whereSql(q, a, params) {
  const conds = [];
  for (const [k, v] of q) {
    if (RESERVED.has(k)) continue;
    if (k === "or" || k === "and") { conds.push(`(${logicSql(k, v, a, params)})`); continue; }
    if (k === "not.or" || k === "not.and") { conds.push(`not (${logicSql(k.slice(4), v, a, params)})`); continue; }
    if (k.includes(".") && !k.includes("->")) throw new ApiError(400, "PGRST100", `filters on embedded rows are not supported here: ${k}`);
    conds.push(filterSql(k, v, a, params));
  }
  return conds.length ? `where ${conds.join(" and ")}` : "";
}
function orderSql(q, a) {
  const o = q.get("order");
  if (!o) return "";
  return "order by " + splitTop(o).map((t) => {
    const [col, ...mods] = t.split(".");
    const dir = mods.includes("desc") ? "desc" : "asc";
    const nulls = mods.includes("nullsfirst") ? " nulls first" : mods.includes("nullslast") ? " nulls last" : "";
    return `${a}.${ident(col)} ${dir}${nulls}`;
  }).join(", ");
}
const pgArray = (arr) => `{${arr.map((v) => (v === null ? "NULL" : `"${String(typeof v === "object" ? JSON.stringify(v) : v).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`)).join(",")}}`;
const argValue = (type, v) => {
  if (v === null || v === undefined) return null;
  if (/^jsonb?$/.test(type)) return JSON.stringify(v);
  if (type.endsWith("[]") && Array.isArray(v)) return pgArray(v);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
};
function pgError(e, caller) {
  if (e instanceof ApiError) return e;
  const code = e.code ?? "XX000";
  const status = code === "42501" ? (caller.role === "anon" ? 401 : 403) : ["23505", "23503"].includes(code) ? 409
    : code === "P0001" || code.startsWith("22") || code.startsWith("23") ? 400 : code === "42883" || code === "42P01" ? 404 : 400;
  const err = new ApiError(status, code, e.message, e.detail ?? null);
  err.hint = e.hint ?? null;
  return err;
}

async function rest(req, res, url, body) {
  const caller = callerOf(req);
  const m = await meta();
  const schema = (req.method === "GET" || req.method === "HEAD" ? req.headers["accept-profile"] : req.headers["content-profile"]) ?? "public";
  if (!SCHEMAS.includes(schema)) throw new ApiError(406, "PGRST106", `The schema must be one of the following: ${SCHEMAS.join(", ")}`);
  const q = url.searchParams;
  const prefer = String(req.headers.prefer ?? "");
  const wantObject = /vnd\.pgrst\.object/.test(req.headers.accept ?? "");
  const path = url.pathname.replace(/^\/rest\/v1\/?/, "");
  aliasNo = 0;

  if (path.startsWith("rpc/")) {
    const fname = path.slice(4);
    const overloads = m.fns.get(`${schema}.${fname}`);
    if (!overloads) throw new ApiError(404, "PGRST202", `Could not find the function ${schema}.${fname} in the schema cache`);
    const args = req.method === "GET" || req.method === "HEAD"
      ? Object.fromEntries([...q].filter(([k]) => !RESERVED.has(k)))
      : (body && body.length ? JSON.parse(body.toString()) : {});
    const keys = Object.keys(args);
    const o = overloads.find((x) => keys.every((k) => x.inputs.some((i) => i.n === k)) && [...x.required].every((r) => keys.includes(r)));
    if (!o) throw new ApiError(404, "PGRST202", `Could not find the function ${schema}.${fname}(${keys.join(", ")}) in the schema cache`);
    const params = []; const named = [];
    for (const k of keys) {
      const t = o.inputs.find((i) => i.n === k).t;
      params.push(argValue(t, args[k]));
      named.push(`${ident(k)} => $${params.length}::${t}`);
    }
    const call = `${schema}.${ident(fname)}(${named.join(", ")})`;
    const out = await asCaller(caller, async (c) => {
      if (o.set || o.composite) {
        // A subquery keeps one-column RETURNS TABLE rows as objects ({ col: value }), as PostgREST returns them.
        const rows = (await c.query(`select coalesce(json_agg(r), '[]'::json) as v from ${o.composite ? `(select * from ${call})` : call} r`, params)).rows[0].v;
        if (o.set) return rows;
        const one = rows[0] ?? null;
        return one && Object.values(one).every((v) => v === null) ? null : one;
      }
      return (await c.query(`select to_json(${call}) as v`, params)).rows[0].v;
    });
    if (o.void) return send(res, 204, null);
    if (wantObject && Array.isArray(out)) {
      if (out.length !== 1) throw new ApiError(406, "PGRST116", "JSON object requested, multiple (or no) rows returned", `The result contains ${out.length} rows`);
      return send(res, 200, out[0]);
    }
    return send(res, 200, out);
  }

  const table = path;
  if (!m.cols.has(`${schema}.${table}`)) throw new ApiError(404, "42P01", `relation "${schema}.${table}" does not exist`);
  const T = `${schema}.${ident(table)}`;
  const items = parseSelect(q.get("select") ?? "*");
  const params = [];
  const limit = q.get("limit"); const offset = q.get("offset");
  const page = `${limit ? `limit ${Number(limit)}` : ""} ${offset ? `offset ${Number(offset)}` : ""}`;
  const countWanted = /count=(exact|planned|estimated)/.test(prefer);
  const representation = /return=representation/.test(prefer);

  if (req.method === "GET" || req.method === "HEAD") {
    const where = whereSql(q, "t", params);
    const inner = items.filter((i) => i.embed && i.inner);
    const innerConds = inner.map((it) => {
      const rel = relation(m, schema, table, it.embed, it.hint);
      return `exists (select 1 from ${schema}.${ident(rel.table)} i where ${rel.on.map(([p, c]) => `i.${ident(c)} = t.${ident(p)}`).join(" and ")})`;
    });
    const whereAll = innerConds.length ? (where ? `${where} and ${innerConds.join(" and ")}` : `where ${innerConds.join(" and ")}`) : where;
    const { rows, count } = await asCaller(caller, async (c) => {
      const count = countWanted ? Number((await c.query(`select count(*) as n from ${T} t ${whereAll}`, params)).rows[0].n) : null;
      if (req.method === "HEAD") return { rows: [], count };
      const sql = `select coalesce(json_agg(x.j), '[]'::json) as v from (select json_build_object(${projection(m, schema, table, "t", items)}) as j from ${T} t ${whereAll} ${orderSql(q, "t")} ${page}) x`;
      return { rows: (await c.query(sql, params)).rows[0].v, count };
    }, { readOnly: true });
    const from = Number(offset ?? 0);
    res.setHeader("Content-Range", `${rows.length ? `${from}-${from + rows.length - 1}` : "*"}/${count ?? "*"}`);
    if (req.method === "HEAD") return send(res, 200, null);
    if (wantObject) {
      if (rows.length !== 1) throw new ApiError(406, "PGRST116", "JSON object requested, multiple (or no) rows returned", `The result contains ${rows.length} rows`);
      return send(res, 200, rows[0]);
    }
    return send(res, 200, rows);
  }

  const cols = m.cols.get(`${schema}.${table}`);
  const finish = async (c, sql) => {
    if (!representation) { await c.query(sql, params); return null; }
    // Like PostgREST: return only the columns asked for (select=id), so a table with column-level select grants still works.
    const ret = items.length && items.every((i) => !i.embed && i.col !== "*") ? [...new Set(items.map((i) => ident(i.col)))].join(", ") : "*";
    return (await c.query(`with r as (${sql} returning ${ret}) select coalesce(json_agg(json_build_object(${projection(m, schema, table, "r", items)})), '[]'::json) as v from r`, params)).rows[0].v;
  };
  let rows;
  if (req.method === "POST") {
    const input = JSON.parse(body.toString() || "null");
    const list = Array.isArray(input) ? input : [input];
    const keys = q.get("columns") ? q.get("columns").split(",").map((x) => x.replace(/"/g, "")) : [...new Set(list.flatMap((r) => Object.keys(r)))];
    keys.forEach((k) => { if (!cols.has(k)) throw new ApiError(400, "PGRST204", `Could not find the '${k}' column of '${table}' in the schema cache`); });
    params.push(JSON.stringify(list));
    const colList = keys.map(ident).join(", ");
    let sql = `insert into ${T} as t (${colList}) select ${colList} from json_populate_recordset(null::${T}, $1::json)`;
    if (/resolution=(merge|ignore)-duplicates/.test(prefer)) {
      const conflict = q.get("on_conflict") ? q.get("on_conflict").split(",") : m.pks.get(`${schema}.${table}`) ?? ["id"];
      const upd = keys.filter((k) => !conflict.includes(k));
      sql += ` on conflict (${conflict.map(ident).join(", ")}) do ${/ignore-duplicates/.test(prefer) || !upd.length ? "nothing" : `update set ${upd.map((k) => `${ident(k)} = excluded.${ident(k)}`).join(", ")}`}`;
    }
    rows = await asCaller(caller, (c) => finish(c, sql));
    if (!representation) return send(res, 201, null);
    return wantObject ? send(res, 201, rows[0] ?? null) : send(res, 201, rows);
  }
  if (req.method === "PATCH") {
    const input = JSON.parse(body.toString() || "{}");
    const keys = Object.keys(input);
    keys.forEach((k) => { if (!cols.has(k)) throw new ApiError(400, "PGRST204", `Could not find the '${k}' column of '${table}' in the schema cache`); });
    params.push(JSON.stringify(input));
    const where = whereSql(q, "t", params);
    const sql = `update ${T} as t set ${keys.map((k) => `${ident(k)} = (json_populate_record(null::${T}, $1::json)).${ident(k)}`).join(", ")} ${where}`;
    rows = await asCaller(caller, (c) => finish(c, sql));
  } else if (req.method === "DELETE") {
    const where = whereSql(q, "t", params);
    rows = await asCaller(caller, (c) => finish(c, `delete from ${T} as t ${where}`));
  } else throw new ApiError(405, "PGRST117", `Unsupported method ${req.method}`);
  if (!representation) return send(res, 204, null);
  if (wantObject) {
    if (rows.length !== 1) throw new ApiError(406, "PGRST116", "JSON object requested, multiple (or no) rows returned", `The result contains ${rows.length} rows`);
    return send(res, 200, rows[0]);
  }
  return send(res, 200, rows);
}

// ---------------------------------------------------------------- sign-in (GoTrue subset)
const userJson = (u) => ({
  id: u.id, aud: "authenticated", role: "authenticated", email: u.email, phone: u.phone ?? "", phone_confirmed_at: u.phone_confirmed_at ?? null,
  email_confirmed_at: u.email_confirmed_at, confirmed_at: u.email_confirmed_at, last_sign_in_at: u.last_sign_in_at,
  app_metadata: u.raw_app_meta_data ?? { provider: "email", providers: ["email"] }, user_metadata: u.raw_user_meta_data ?? {},
  identities: [], created_at: u.created_at, updated_at: u.updated_at, is_anonymous: false,
});
function session(u) {
  const now = Math.floor(Date.now() / 1000);
  const access_token = signJwt({ sub: u.id, aud: "authenticated", role: "authenticated", email: u.email, iat: now, exp: now + 3600, session_id: randomUUID(), aal: "aal1" });
  const refresh_token = randomBytes(16).toString("hex");
  refreshTokens.set(refresh_token, u.id);
  return { access_token, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, refresh_token, user: userJson(u) };
}
const authError = (status, error_code, msg) => Object.assign(new ApiError(status, error_code, msg), { auth: true });
async function auth(req, res, url, body) {
  const path = url.pathname.replace(/^\/auth\/v1/, "");
  const input = body && body.length ? JSON.parse(body.toString()) : {};
  const getUser = async (where, v) => (await pool.query(`select * from auth.users where ${where} = $1`, [v])).rows[0];
  if (path === "/settings") return send(res, 200, { external: { email: true }, disable_signup: false, mailer_autoconfirm: true });
  if (path === "/signup" && req.method === "POST") {
    const email = String(input.email ?? "").trim().toLowerCase();
    if (!email || !input.password) throw authError(400, "validation_failed", "Signup requires a valid password");
    if (String(input.password).length < 6) throw authError(422, "weak_password", "Password should be at least 6 characters.");
    if (await getUser("lower(email)", email)) throw authError(422, "user_already_exists", "User already registered");
    let u;
    try {
      u = (await pool.query(`insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at, last_sign_in_at)
        values ($1, $2, $3, now(), now()) returning *`, [email, hashPw(String(input.password)), input.data ?? {}])).rows[0];
    } catch (e) {
      console.error("[local-stack] sign-up refused by the database:", e.message);
      throw authError(500, "unexpected_failure", "Database error saving new user");
    }
    return send(res, 200, session(u));
  }
  if (path === "/token" && req.method === "POST") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      const u = await getUser("lower(email)", String(input.email ?? "").trim().toLowerCase());
      if (!u || !checkPw(String(input.password ?? ""), u.encrypted_password)) throw Object.assign(authError(400, "invalid_credentials", "Invalid login credentials"), { grant: true });
      await pool.query(`update auth.users set last_sign_in_at = now() where id = $1`, [u.id]);
      return send(res, 200, session(u));
    }
    if (grant === "refresh_token") {
      const id = refreshTokens.get(input.refresh_token);
      if (!id) throw authError(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
      refreshTokens.delete(input.refresh_token);
      return send(res, 200, session(await getUser("id", id)));
    }
    throw authError(400, "validation_failed", "unsupported grant_type");
  }
  const claims = verifyJwt(/^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "");
  if (path === "/user") {
    if (!claims?.sub) throw authError(403, "bad_jwt", "invalid JWT: unable to parse or verify signature");
    let u = await getUser("id", claims.sub);
    if (!u) throw authError(403, "user_not_found", "User from sub claim in JWT does not exist");
    if (req.method === "PUT") {
      if (input.password) await pool.query(`update auth.users set encrypted_password = $2, updated_at = now() where id = $1`, [u.id, hashPw(String(input.password))]);
      if (input.data) await pool.query(`update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}') || $2::jsonb where id = $1`, [u.id, JSON.stringify(input.data)]);
      u = await getUser("id", claims.sub);
    }
    return send(res, 200, userJson(u));
  }
  if (path === "/logout") return send(res, 204, null);
  if (path === "/recover" || path === "/otp" || path === "/resend") return send(res, 200, {});
  throw authError(404, "not_found", `not supported here: ${path}`);
}

// ---------------------------------------------------------------- storage (files on disk, rows in storage.objects)
const signedTokens = new Map(); // token -> { bucket, name, exp }
async function storage(req, res, url, body) {
  const caller = callerOf(req);
  const path = decodeURIComponent(url.pathname.replace(/^\/storage\/v1/, ""));
  const fileOf = (bucket, name) => join(FILES, bucket, name);
  const canSee = (bucket, name) => asCaller(caller, async (c) => (await c.query(`select 1 from storage.objects where bucket_id = $1 and name = $2`, [bucket, name])).rowCount > 0);
  const sign = (bucket, name, expiresIn) => {
    const token = randomBytes(16).toString("hex");
    signedTokens.set(token, { bucket, name, exp: Date.now() + Number(expiresIn ?? 600) * 1000 });
    return `/object/sign/${bucket}/${name.split("/").map(encodeURIComponent).join("/")}?token=${token}`;
  };
  let m;
  if ((m = /^\/object\/sign\/([^/]+)\/(.+)$/.exec(path)) && req.method === "GET") {
    const t = signedTokens.get(url.searchParams.get("token") ?? "");
    if (!t || t.bucket !== m[1] || t.name !== m[2] || t.exp < Date.now()) throw new ApiError(400, "InvalidJWT", "invalid signature");
    return sendFile(res, fileOf(m[1], m[2]), req);
  }
  if ((m = /^\/object\/sign\/([^/]+)\/(.+)$/.exec(path)) && req.method === "POST") {
    const input = JSON.parse(body.toString() || "{}");
    if (!(await canSee(m[1], m[2]))) throw new ApiError(400, "not_found", "Object not found");
    return send(res, 200, { signedURL: sign(m[1], m[2], input.expiresIn) });
  }
  if ((m = /^\/object\/sign\/([^/]+)$/.exec(path)) && req.method === "POST") {
    const input = JSON.parse(body.toString() || "{}");
    const out = [];
    for (const p of input.paths ?? []) out.push((await canSee(m[1], p)) ? { path: p, signedURL: sign(m[1], p, input.expiresIn), error: null } : { path: p, signedURL: null, error: "Either the object does not exist or you do not have access to it" });
    return send(res, 200, out);
  }
  if ((m = /^\/object\/(?:authenticated\/|public\/)?([^/]+)\/(.+)$/.exec(path)) && req.method === "GET") {
    if (!(await canSee(m[1], m[2]))) throw new ApiError(400, "not_found", "Object not found");
    return sendFile(res, fileOf(m[1], m[2]), req);
  }
  if ((m = /^\/object\/([^/]+)\/(.+)$/.exec(path)) && (req.method === "POST" || req.method === "PUT")) {
    const [, bucket, name] = m;
    let bytes = body;
    const ct = String(req.headers["content-type"] ?? "");
    if (ct.startsWith("multipart/form-data")) {
      const form = await new Response(body, { headers: { "content-type": ct } }).formData();
      const file = [...form.values()].find((v) => typeof v === "object");
      bytes = file ? Buffer.from(await file.arrayBuffer()) : Buffer.alloc(0);
    }
    const upsert = req.headers["x-upsert"] === "true" || req.method === "PUT";
    await asCaller(caller, async (c) => {
      const exists = (await c.query(`select 1 from storage.objects where bucket_id = $1 and name = $2`, [bucket, name])).rowCount > 0;
      if (exists && !upsert) throw new ApiError(400, "Duplicate", "The resource already exists");
      if (!exists) await c.query(`insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3)`, [bucket, name, caller.claims.sub ?? null]);
    });
    mkdirSync(dirname(fileOf(bucket, name)), { recursive: true });
    writeFileSync(fileOf(bucket, name), bytes);
    return send(res, 200, { Key: `${bucket}/${name}`, Id: randomUUID() });
  }
  if ((m = /^\/object\/([^/]+)$/.exec(path)) && req.method === "DELETE") {
    const input = JSON.parse(body.toString() || "{}");
    const gone = await asCaller(caller, async (c) => (await c.query(`delete from storage.objects where bucket_id = $1 and name = any($2) returning name`, [m[1], input.prefixes ?? []])).rows);
    for (const r of gone) rmSync(fileOf(m[1], r.name), { force: true });
    return send(res, 200, gone.map((r) => ({ name: r.name, bucket_id: m[1] })));
  }
  throw new ApiError(404, "not_found", `not supported here: ${req.method} ${path}`);
}

// ---------------------------------------------------------------- server
function send(res, status, data) {
  if (data === null || status === 204) { res.writeHead(status === 200 && data === null ? 200 : status, { "content-type": "application/json" }); return res.end(status === 204 ? undefined : "null"); }
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}
function sendFile(res, file, req) {
  if (!existsSync(file)) throw new ApiError(400, "not_found", "Object not found");
  const data = readFileSync(file);
  // Like Supabase storage, answer byte-range requests: a browser can't seek in a video without them.
  const range = /^bytes=(\d*)-(\d*)$/.exec(String(req?.headers?.range ?? ""));
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, data.length - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), data.length - 1) : data.length - 1;
    if (start > end || start >= data.length) { res.writeHead(416, { "content-range": `bytes */${data.length}` }); return res.end(); }
    res.writeHead(206, { "content-type": "application/octet-stream", "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${data.length}`, "content-length": end - start + 1 });
    return res.end(data.subarray(start, end + 1));
  }
  res.writeHead(200, { "content-type": "application/octet-stream", "accept-ranges": "bytes", "content-length": data.length });
  res.end(data);
}

export function startServer(port = PORT) {
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const url = new URL(req.url, "http://localhost");
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "*");
    res.setHeader("access-control-allow-methods", "GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS");
    res.setHeader("access-control-expose-headers", "content-range");
    if (req.method === "OPTIONS") return send(res, 204, null);
    try {
      if (url.pathname.startsWith("/rest/v1")) return await rest(req, res, url, body);
      if (url.pathname.startsWith("/auth/v1")) return await auth(req, res, url, body);
      if (url.pathname.startsWith("/storage/v1")) return await storage(req, res, url, body);
      if (url.pathname === "/health") return send(res, 200, { ok: true });
      throw new ApiError(404, "not_found", "not found");
    } catch (e) {
      const err = pgError(e, callerOf(req));
      if (process.env.LOCAL_STACK_LOG) console.error(`[local-stack] ${req.method} ${url.pathname}${url.search} -> ${err.status} ${err.code} ${err.message}${body.length && body.length < 400 ? ` body=${body}` : ""}`);
      if (e.grant) return send(res, 400, { error: "invalid_grant", error_description: err.message, code: err.status, error_code: err.code, msg: err.message });
      if (e.auth) return send(res, err.status, { code: err.status, error_code: err.code, msg: err.message });
      if (url.pathname.startsWith("/storage/v1")) return send(res, err.status, { statusCode: String(err.status), error: err.code, message: err.message });
      return send(res, err.status ?? 400, { code: err.code, details: err.details ?? null, hint: err.hint ?? null, message: err.message });
    }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--reset")) {
    await resetDatabase();
    console.log(`[local-stack] database ready: ${DB_URL.replace(/\/\/[^@]*@/, "//")}`);
  }
  if (!process.argv.includes("--reset-only")) {
    await startServer();
    console.log(`[local-stack] Supabase API stand-in on http://127.0.0.1:${PORT} (anon key ${ANON_KEY}, service key ${SERVICE_KEY})`);
  }
}
