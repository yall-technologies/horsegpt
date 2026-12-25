// Fills one row in any table (its parents too), owned by one made-up member, so row security can be tried on every
// table without a hand-written setup for each. Runs inside a transaction that is always rolled back.
import { randomUUID } from "node:crypto";
import { db } from "./rls-harness.mjs";

const PARENT_DEPTH = 3;
// Whole numbers count up from here, so unique columns never clash; the top still fits the smallest number type.
const FROM = 20000;
const ROOM = 12000;
let used = 0;
// Where a column has a fixed list of values, the row starts on the most private one.
const PRIVATE_FIRST = ["private", "only_me", "me", "owner", "draft", "hidden", "pending", "requested", "open"];
const PERSON = /(^|_)(user|owner|member|author|sender|created_by|requester|creator|holder|rider_user|account)(_id)?$/;

/** A column that says whose row it is. */
export function isPerson(t, c) {
  const parent = t.parents[c.col];
  if (parent) return (parent.table === "users" && parent.ns === "auth") || ["accounts", "user_profiles"].includes(parent.table);
  return c.type === "uuid" && PERSON.test(c.col);
}

const rows = async (sql, params) => (await db.query(sql, params)).rows;

export async function readSchema() {
  const tables = new Map();
  for (const r of await rows(`
    select c.relname as name, a.attname as col, a.attnotnull as need, a.atthasdef as has_default,
      a.attgenerated <> '' or a.attidentity = 'a' as made, format_type(a.atttypid, null) as type, t.typtype as kind,
      (select e.enumlabel from pg_enum e where e.enumtypid = a.atttypid order by e.enumsortorder limit 1) as first_enum
    from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      join pg_type t on t.oid = a.atttypid
    where c.relnamespace = 'horsegpt'::regnamespace and c.relkind in ('r', 'p') order by c.relname, a.attnum`)) {
    if (!tables.has(r.name)) tables.set(r.name, { name: r.name, cols: [], parents: {}, lists: {}, checks: [], onlyOne: [] });
    tables.get(r.name).cols.push(r);
  }
  for (const r of await rows(`
    select c.relname as name, k.contype, k.conname, pg_get_constraintdef(k.oid) as def, f.relname as parent, f.relnamespace::regnamespace::text as ns,
      (select array_agg(attname::text) from pg_attribute where attrelid = k.conrelid and attnum = any(k.conkey)) as cols,
      (select array_agg(attname::text) from pg_attribute where attrelid = k.confrelid and attnum = any(k.confkey)) as parent_cols
    from pg_constraint k join pg_class c on c.oid = k.conrelid left join pg_class f on f.oid = k.confrelid
    where k.connamespace = 'horsegpt'::regnamespace and k.contype in ('c', 'f')`)) {
    const t = tables.get(r.name);
    if (!t) continue;
    if (r.contype === "f" && r.cols.length === 1) t.parents[r.cols[0]] = { table: r.parent, ns: r.ns, col: r.parent_cols[0] };
    if (r.contype === "c") {
      t.checks.push(r.conname);
      const list = /^CHECK \(\((\w+) = ANY \(ARRAY\[(.+)\]\)\)\)$/.exec(r.def) ?? /^CHECK \(\(\((\w+) IS NULL\) OR \(\1 = ANY \(ARRAY\[(.+)\]\)\)\)\)$/.exec(r.def);
      if (list) t.lists[list[1]] = [...list[2].matchAll(/'([^']*)'/g)].map((m) => m[1]);
    }
  }
  for (const r of await rows(`
    select c.relname as name, i.indexrelid::regclass::text as index, (select conname from pg_constraint where conindid = i.indexrelid limit 1) as con,
      (select array_agg(attname::text) from pg_attribute where attrelid = c.oid and attnum = any(i.indkey)) as cols
    from pg_index i join pg_class c on c.oid = i.indrelid where c.relnamespace = 'horsegpt'::regnamespace and i.indisunique`)) {
    const t = tables.get(r.name);
    if (!t) continue;
    if (!r.con) t.onlyOne.push(r.index); // "only one of these at a time"
    else if (r.cols?.length === 1) delete t.lists[r.cols[0]]; // each listed value may already be taken
  }
  return tables;
}

/** These tables and every table their links lead to, as far as seed() follows them. */
function withParents(tables, names, depth = PARENT_DEPTH, seen = new Set()) {
  for (const n of names) {
    const t = tables.get(n);
    if (!t) continue;
    seen.add(n);
    if (depth > 0) withParents(tables, Object.values(t.parents).map((x) => x.table), depth - 1, seen);
  }
  return seen;
}

/** Checks on what a value looks like would refuse made-up rows; who may see a row is what's tested here. */
export async function setChecksAside(tables, names) {
  for (const n of withParents(tables, names)) {
    const { checks, onlyOne } = tables.get(n);
    if (onlyOne.length) await db.query(`drop index ${onlyOne.join(", ")}`);
    if (checks.length) await db.query(`alter table horsegpt.${n} ${checks.map((c) => `drop constraint "${c}"`).join(", ")}`);
  }
}

function plain(type) {
  if (type.endsWith("[]") || /^(json|jsonb)$/.test(type)) return "{}";
  if (/^(horsegpt\.|extensions\.)?(vector|tsvector|geography|geometry|interval)/.test(type)) return null;
  if (/range$/.test(type)) return "empty";
  if (/int/.test(type)) return FROM + (used++ % ROOM);
  if (/numeric|double|real/.test(type)) return 1;
  if (/^timestamp/.test(type)) return new Date().toISOString();
  if (type === "date") return new Date().toISOString().slice(0, 10);
  if (/^time/.test(type)) return "09:00";
  if (type === "boolean") return false;
  if (type === "uuid") return randomUUID();
  if (type === "inet") return "192.0.2.1";
  if (type === "bytea") return "\\x00";
  return `x${randomUUID().replaceAll("-", "")}`;
}

/** One row owned by `owner`, with the parents its links need. `set` wins over the made-up values. */
export async function seed(tables, name, owner, set = {}, depth = PARENT_DEPTH) {
  const t = tables.get(name);
  const row = {};
  for (const c of t.cols) {
    if (c.made) continue;
    const parent = t.parents[c.col];
    if (c.col in set) row[c.col] = set[c.col];
    else if (isPerson(t, c)) row[c.col] = name === "accounts" ? randomUUID() : owner; // the owner already has an account
    else if (parent && depth > 0 && parent.table !== name && tables.has(parent.table)) {
      row[c.col] = (await seed(tables, parent.table, owner, {}, depth - 1))[parent.col];
    } else if (t.lists[c.col] && c.type === "text") row[c.col] = PRIVATE_FIRST.find((v) => t.lists[c.col].includes(v)) ?? t.lists[c.col][0];
    else if (c.type === "boolean") row[c.col] = false;
    else if (c.kind === "e") row[c.col] = c.first_enum;
    else if (c.need && !c.has_default) row[c.col] = plain(c.type);
  }
  const cols = Object.keys(row).filter((k) => row[k] !== undefined);
  // Triggers and link checks are set aside only while the row goes in.
  await db.query("set local session_replication_role = replica");
  const values = cols.length ? `(${cols.map((c) => `"${c}"`).join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})` : "default values";
  const made = await rows(`insert into horsegpt.${name} ${values} returning *`, cols.map((c) => row[c]));
  await db.query("set local session_replication_role = origin");
  return made[0];
}

/** The same row on every setting that could open it to others: each value of a fixed list, each switch turned on. */
export function variants(t) {
  const out = [{}];
  for (const [col, values] of Object.entries(t.lists)) for (const v of values) out.push({ [col]: v });
  for (const c of t.cols) if (c.type === "boolean" && !c.made) out.push({ [c.col]: true });
  return out;
}
