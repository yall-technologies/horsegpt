// One row in every table of the locked-away part of the database (messages, notes, private links), owned by one made-up
// member. supabase/test/harness/every-table.mjs does the same for the ordinary tables. Used inside a transaction that is
// always rolled back.
import { randomUUID } from "node:crypto";
import { db } from "../../supabase/test/harness/rls-harness.mjs";
import { seed } from "../../supabase/test/harness/every-table.mjs";

const PLACE = "horsegpt_lockbox";
const DEPTH = 3; // links followed from one table to the next
const PLAIN = [ // the first that fits the column's type wins; any other type gets a made-up text
  [/\[\]$|^json/, () => "{}"],
  [/^(small|big)?int|^numeric|^double|^real/, () => 1],
  [/^date$|^timestamp/, () => new Date().toISOString()],
  [/^boolean$/, () => false],
  [/^bytea$/, () => "\\x00"],
];
const q = (name) => `"${name}"`;

/** Each table's columns, with the table each one links to. */
export async function lockboxTables() {
  const { rows } = await db.query(`
    select c.relname as name, a.attname as col, a.attnotnull as need, a.atthasdef as given,
      a.attgenerated <> '' or a.attidentity = 'a' as made, format_type(a.atttypid, null) as type,
      f.relname as parent, f.relnamespace::regnamespace::text as place,
      (select attname from pg_attribute where attrelid = k.confrelid and attnum = k.confkey[1]) as key
    from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      left join lateral (select * from pg_constraint where conrelid = c.oid and contype = 'f' and conkey = array[a.attnum] limit 1) k on true
      left join pg_class f on f.oid = k.confrelid
    where c.relnamespace = $1::regnamespace and c.relkind in ('r', 'p') order by c.relname, a.attnum`, [PLACE]);
  const tables = new Map();
  for (const r of rows) tables.set(r.name, [...(tables.get(r.name) ?? []), r]);
  return tables;
}

/** Rules on what a value looks like would refuse made-up rows; whose row it is, is what's tried here. */
export async function setLockboxChecksAside() {
  const { rows } = await db.query(`select conrelid::regclass::text as name, conname from pg_constraint
    where connamespace = $1::regnamespace and contype = 'c'`, [PLACE]);
  for (const r of rows) await db.query(`alter table ${r.name} drop constraint ${q(r.conname)}`);
}

const plain = (type) => (PLAIN.find(([fits]) => fits.test(type))?.[1] ?? randomUUID)();

/** Adds the row, with the rows its links need, and gives it back. */
export async function lockboxRow(lockbox, tables, name, owner, depth = DEPTH) {
  if (name === "links") { // every member has theirs already
    return (await db.query(`select * from ${PLACE}.links where user_id = $1`, [owner])).rows[0];
  }
  const row = {};
  for (const c of lockbox.get(name)) {
    if (c.made) continue;
    if (c.place === "auth" || /(^|_)user_id$/.test(c.col)) row[c.col] = owner;
    else if (c.parent && c.parent !== name && depth > 0) {
      const parent = c.place === PLACE
        ? await lockboxRow(lockbox, tables, c.parent, owner, depth - 1)
        : await seed(tables, c.parent, owner, {}, depth - 1);
      row[c.col] = parent[c.key];
    } else if (c.need && !c.given) row[c.col] = plain(c.type);
  }
  const cols = Object.keys(row), values = Object.values(row);
  await db.query("set local session_replication_role = replica"); // triggers and links are set aside only while the row goes in
  const what = cols.length === 0 ? "default values" : `(${cols.map(q).join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`;
  const made = await db.query(`insert into ${PLACE}.${q(name)} ${what} on conflict do nothing returning *`, values);
  await db.query("set local session_replication_role = origin");
  if (made.rows[0]) return made.rows[0];
  if (cols.length === 0) return (await db.query(`select * from ${PLACE}.${q(name)} limit 1`)).rows[0]; // one row for everybody
  const there = cols.findIndex((c) => row[c] === owner || lockbox.get(name).some((x) => x.col === c && x.parent));
  return (await db.query(`select * from ${PLACE}.${q(name)} where ${q(cols[there])} = $1`, [values[there]])).rows[0];
}
