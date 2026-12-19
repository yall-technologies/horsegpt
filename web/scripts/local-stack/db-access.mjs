// Database access: the connection pool, who is calling, running as that caller, and the schema metadata.
import pg from "pg";
import { DB_URL, SERVICE_KEY, ANON_KEY, SCHEMAS } from "./config.mjs";
import { verifyJwt } from "./tokens.mjs";


// ---------------------------------------------------------------- database access
export const pool = new pg.Pool({ connectionString: DB_URL, max: 8 });
// Who is calling: the service key, a signed-in member (their token), or anyone (anon).
export function callerOf(req) {
  const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1] ?? req.headers.apikey ?? "";
  if (bearer === SERVICE_KEY || req.headers.apikey === SERVICE_KEY && !req.headers.authorization) return { role: "service_role", claims: { role: "service_role" } };
  const claims = bearer && bearer !== ANON_KEY ? verifyJwt(bearer) : null;
  if (claims?.sub) return { role: "authenticated", claims };
  return { role: "anon", claims: { role: "anon" } };
}
export async function asCaller(caller, fn, { readOnly = false } = {}) {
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
export let META = null;
export async function meta() {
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
