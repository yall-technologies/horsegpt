// "Download my data" never holds another member's rows. Every table gets a row that belongs to somebody else, on every
// setting that could open it, and a new member's download must stay exactly what it was before those rows were there.
// A list that an app adds later is tried with no line here, as long as the made-up rows show up for their own owner.
// What it can't see: a leak that needs two settings at once, as each is tried alone, or rows in two tables that no link
// joins, when they are not in the same group. Works on a database that has every migration applied.
// Usage: DATABASE_URL=postgres://... node scripts/rls-test/new-member-download.mjs   (add PRINT=1 to list what the owner sees)
import { as, asOwner, check, db, finish } from "../../supabase/test/harness/rls-harness.mjs";
import { member } from "../../supabase/test/harness/profiles_social-helpers.mjs";
import { readSchema, seed, setChecksAside, variants } from "../../supabase/test/harness/every-table.mjs";
import { lockboxRow, lockboxTables, setLockboxChecksAside } from "./lockbox-rows.mjs";

// A member has an account and an email from the start, and the third is only the time. Money requests name both sides in
// columns that the made-up rows don't fill with a member. Another member's row in them would still show for the new member.
const SAME_FOR_OWNER = ["account", "exported_at", "login_email", "money_requests"];
const GROUP = 40; // tables at a time: one transaction over all of them would hold more locks than the server allows
const SHOWN = 200; // letters of a leaked list
const tables = await readSchema();
const all = [...tables.values()];
const lockbox = await lockboxTables();
const seen = new Map(), notTried = [], doubles = [], filled = new Set(), lists = new Set();
let rows = 0;

async function download(who) {
  await as("authenticated", who);
  const { x } = (await db.query("select horsegpt.my_data_export() as x")).rows[0];
  await asOwner();
  return new Map(Object.entries(x).map(([name, value]) => [name, JSON.stringify(value)]));
}

/** One row for each setting. Each belongs to a member of its own, so two rows never want the same place. */
async function fill(t, owners) {
  let made = 0;
  for (const [i, setting] of variants(t).entries()) {
    owners[i] ??= await member();
    await asOwner();
    await db.query("savepoint row");
    try {
      await seed(tables, t.name, owners[i], setting);
      made++;
    } catch (e) {
      await db.query("rollback to savepoint row");
      if (i === 0) notTried.push(`${t.name}: ${e.message}`);
      else doubles.push(`${t.name} ${JSON.stringify(setting)}`);
    }
  }
  rows += made;
}

/** A new member's download before and after `put` adds other members' rows to these tables. */
async function tryRows(names, put) {
  await db.query("begin");
  const newcomer = await member(), owners = [await member()];
  await asOwner();
  await setChecksAside(tables, names);
  const before = await download(newcomer), ownBefore = await download(owners[0]);
  await put(owners);
  const after = await download(newcomer), ownAfter = await download(owners[0]);
  for (const name of after.keys()) lists.add(name);
  for (const [name, value] of after) if (value !== before.get(name)) seen.set(name, value.slice(0, SHOWN));
  for (const [name, value] of ownAfter) if (value !== ownBefore.get(name)) filled.add(name);
  await db.query("rollback");
}

for (let i = 0; i < all.length; i += GROUP) {
  const group = all.slice(i, i + GROUP);
  await tryRows(group.map((t) => t.name), async (owners) => { for (const t of group) await fill(t, owners); });
}
const linked = [...lockbox.values()].flat().filter((c) => c.place === "horsegpt").map((c) => c.parent);
await tryRows(linked, async ([owner]) => {
  await setLockboxChecksAside();
  for (const name of lockbox.keys()) {
    await db.query("savepoint row");
    try {
      await lockboxRow(lockbox, tables, name, owner);
      rows++;
    } catch (e) {
      await db.query("rollback to savepoint row");
      notTried.push(`locked away, ${name}: ${e.message}`);
    }
  }
});
console.log(`download: ${lists.size} lists, ${all.length + lockbox.size} tables, ${rows} rows of other members; their owner sees ${filled.size} lists change`);
if (doubles.length > 0) console.log(`left out, the database allows only one such row: ${doubles.join(", ")}`);
if (process.env.PRINT) console.log([...filled].sort().join(" "));

await check("somebody else has a row in every table", async () => {
  if (notTried.length > 0) throw new Error(notTried.join("\n"));
});
await check("a new member's download holds nothing of anybody else's", async () => {
  if (seen.size > 0) throw new Error([...seen].map(([name, value]) => `${name}: ${value}`).join("\n"));
});
await check("the rows are real: their owner sees every list change but the ones named here", async () => {
  if (filled.size === 0) throw new Error(`the owner sees none of ${lists.size} lists change, so nothing was tried`);
  const gone = SAME_FOR_OWNER.filter((name) => !lists.has(name)), still = [...lists].filter((name) => !filled.has(name) && !SAME_FOR_OWNER.includes(name));
  if (gone.length > 0) throw new Error(`not in the download any more: ${gone.join(", ")}`);
  if (still.length > 0) throw new Error(`no made-up row reaches these lists, so a leak there might not show: ${still.join(", ")}`);
});
await finish();
