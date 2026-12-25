// Every table in the app, tried by someone it isn't for. One made-up member owns a row; another member and a signed-out
// visitor then try to read, change, delete or add rows in that name, on every setting that could open the row.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_every_table.mjs   (add PRINT=1 to list what is open)
import { as, asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { member } from "./harness/profiles_social-helpers.mjs";
import { isPerson, readSchema, seed, setChecksAside, variants } from "./harness/every-table.mjs";
import { MEMBERS_READ, NAMES_SOMEONE_ELSE, OPENED_BY, SIGNED_OUT_OPENED_BY, SIGNED_OUT_READ } from "./harness/every-table-rules.mjs";

const found = { member: {}, visitor: {}, changed: [], deleted: [], added: [], notTried: [], ownerSees: 0, tries: 0, tables: 0 };
const q = (c) => `"${c}"`;

/** Runs one statement as someone, then takes it back. Rows touched, 0 when refused, 1 when only a later check stopped it. */
async function attempt(role, uid, sql, params = []) {
  await db.query("savepoint attempt");
  await as(role, uid);
  let touched = 0;
  try {
    const r = await db.query(sql, params);
    touched = r.command === "SELECT" ? Number(r.rows[0].n) : r.rowCount;
  } catch (e) {
    if (/^23/.test(e.code) && (e.constraint || e.column)) touched = 1; // past row security, stopped by a link or a unique value
    else if (!/^(42501|22|23|P0)/.test(e.code)) throw e; // our own trigger said no
  }
  await db.query("rollback to savepoint attempt");
  await asOwner();
  found.tries++;
  return touched;
}

async function columns(table, right) {
  const r = await db.query(`select attname as col from pg_attribute where attrelid = ('horsegpt.' || $1)::regclass and attnum > 0
    and not attisdropped and attgenerated = '' and attidentity <> 'a' and has_column_privilege('authenticated', attrelid, attnum, $2)`, [table, right]);
  return r.rows.map((x) => x.col);
}

async function tryTable(tables, t, owner, other) {
  const name = `horsegpt.${t.name}`;
  const read = `select count(*) as n from ${name}`;
  const edit = await columns(t.name, "UPDATE");
  const add = await columns(t.name, "INSERT");
  // Adding a row in someone's name only matters where that name can be filled in at all.
  const names = t.cols.filter((c) => add.includes(c.col) && isPerson(t, c)).map((c) => c.col);
  const change = edit.length ? `update ${name} set ${edit.map((c) => `${q(c)} = ${q(c)}`).join(", ")}` : null;
  const remove = `delete from ${name}`;
  const before = { member: await attempt("authenticated", other, read), visitor: await attempt("anon", null, read), owner: await attempt("authenticated", owner, read),
    change: change ? await attempt("authenticated", other, change) : 0, remove: await attempt("authenticated", other, remove) };
  let ownerSaw = false;
  for (const v of variants(t)) {
    await db.query("savepoint setting");
    try {
      const row = await seed(tables, t.name, owner, v);
      const setting = Object.entries(v)[0] ?? null;
      if (await attempt("authenticated", other, read) > before.member) (found.member[t.name] ??= []).push(setting);
      if (await attempt("anon", null, read) > before.visitor) (found.visitor[t.name] ??= []).push(setting);
      ownerSaw ||= (await attempt("authenticated", owner, read)) > before.owner;
      if (change && await attempt("authenticated", other, change) > before.change) found.changed.push(t.name);
      if (await attempt("authenticated", other, remove) > before.remove) found.deleted.push(t.name);
      if (NAMES_SOMEONE_ELSE.includes(t.name) || names.length === 0 || !names.some((c) => row[c] === owner)) continue;
      const cols = add.filter((c) => row[c] !== null && !["id", "row_uuid"].includes(c));
      const text = (await db.query(`select ${cols.map((c) => `${q(c)}::text as ${q(c)}`).join(", ")} from ${name} where ctid = (select max(ctid) from ${name})`)).rows[0];
      if (await attempt("authenticated", other, `insert into ${name} (${cols.map(q).join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")})`, cols.map((c) => text[c]))) found.added.push(`${t.name} (${names.join(", ")})`);
    } catch (e) {
      found.notTried.push(`${t.name}: ${e.message}`);
    } finally {
      await db.query("rollback to savepoint setting");
      await asOwner();
    }
  }
  if (ownerSaw) found.ownerSees++;
  found.tables++;
}

/** { table: [null or [column, value]] } as an always-open list and an opened-by map. */
function split(hits) {
  const always = [], by = {};
  for (const [table, settings] of Object.entries(hits)) {
    if (settings.includes(null)) always.push(table);
    else for (const [col, value] of settings) ((by[table] ??= {})[col] ??= []).push(value);
  }
  return { always, by };
}

const sorted = (x) => JSON.stringify(x, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v), 1);
function same(what, got, want) {
  const a = sorted(got), b = sorted(want);
  if (a !== b) throw new Error(`${what}: read the rule, then edit every-table-rules.mjs.\n  found    ${a}\n  expected ${b}`);
}
const none = (what, list) => { if (list.length) throw new Error(`${what}: ${[...new Set(list)].join(", ")}`); };

// A group at a time, each rolled back: one transaction over every table would hold more locks than the server allows.
const GROUP = 40;
const tables = await readSchema();
const all = [...tables.values()];
for (let i = 0; i < all.length; i += GROUP) {
  const group = all.slice(i, i + GROUP);
  await db.query("begin");
  const owner = await member();
  const other = await member();
  await asOwner();
  await setChecksAside(tables, group.map((t) => t.name));
  for (const t of group) await tryTable(tables, t, owner, other);
  await db.query("rollback");
}

const members = split(found.member), visitors = split(found.visitor);
if (process.env.PRINT) console.log(JSON.stringify({ members, visitors }));
console.log(`${found.tables} tables, ${found.tries} tries; the owner sees the row in ${found.ownerSees}`);

await check("every table was tried", async () => none("could not be tried", found.notTried));
await check("nobody changes another member's row", async () => none("changed", found.changed));
await check("nobody deletes another member's row", async () => none("deleted", found.deleted));
await check("nobody adds a row in another member's name", async () => none("added", found.added));
await check("other members read only the tables listed", async () => same("members", members.always.sort(), [...MEMBERS_READ].sort()));
await check("and closed rows open only on the settings listed", async () => same("members, opened", members.by, OPENED_BY));
await check("signed out, only what is listed", async () => {
  same("signed out", visitors.always.sort(), [...SIGNED_OUT_READ].sort());
  same("signed out, opened", visitors.by, SIGNED_OUT_OPENED_BY);
});
await finish();
