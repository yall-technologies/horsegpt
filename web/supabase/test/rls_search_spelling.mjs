// Close spellings for a search that found nothing (migration 20261224188000), run AS the signed-in role.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_search_spelling.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { expect, rows, member } from "./harness/research_memory-helpers.mjs";

const spell = async (q, kinds = null) => (await rows(`select unnest(horsegpt.search_spelling($1, $2)) t`, [q, kinds])).map((r) => r.t);
const near = (q) => rows(`select * from horsegpt.member_search_near($1)`, [q]);
const horse = (owner, name, extra = {}) => insert("animals", { owner_id: owner, name, ...extra });
const event = (name, extra = {}) =>
  insert("events", { name, slug: `t-${randomUUID().slice(0, 8)}`, kind: "jackpot", starts_on: "2099-01-01", status: "published", ...extra });
async function insert(table, row) {
  await asOwner();
  const keys = Object.keys(row);
  const marks = keys.map((_, i) => `$${i + 1}`).join(", ");
  await db.query("set local session_replication_role = replica"); // made-up rows go in without the producer and form rules
  await db.query(`insert into horsegpt.${table} (${keys.join(", ")}) values (${marks})`, Object.values(row));
  await db.query("set local session_replication_role = origin");
}
async function named(first, last, adultOn = null) {
  const id = await member();
  await asOwner();
  await db.query("set local session_replication_role = replica");
  await db.query(
    `update horsegpt.accounts set first_name = $2, last_name = $3, adult_on = coalesce($4::date, adult_on) where user_id = $1`,
    [id, first, last, adultOn]);
  await db.query("set local session_replication_role = origin");
  return id;
}

await check("a mistyped horse, event or place finds the right name first", async () => {
  const me = await member();
  await horse(me, "Copper Lantern");
  await event("Bluebonnet Barrel Bash", { city: "Weatherford" });
  await as("authenticated", me);
  expect((await spell("Coper Lantren", ["horse"]))[0] === "copper lantern", "horse");
  expect((await spell("copperlantern"))[0] === "copper lantern", "joined words");
  expect((await spell("blubonet barel", ["event"]))[0].startsWith("bluebonnet barrel"), "event");
  expect((await spell("Weatherfrod", ["event"]))[0] === "weatherford", "city");
});
await check("kinds are kept apart, and nothing close gives nothing", async () => {
  const me = await member();
  await horse(me, "Copper Lantern");
  await as("authenticated", me);
  expect((await spell("Coper Lantren", ["listing"])).length === 0, "ads only");
  expect((await spell("zzqx vvkj")).length === 0, "nothing close");
  expect((await spell("co")).length === 0, "too short");
});
await check("no name leaks: a hidden horse and a draft event are never suggested", async () => {
  const other = await member();
  const me = await member();
  await horse(other, "Velvet Thimble", { hidden_at: new Date() });
  await event("Marigold Futurity", { status: "draft" });
  await as("authenticated", me);
  expect(!(await spell("Velvet Thimbel")).includes("velvet thimble"), "hidden horse");
  expect(!(await spell("Marigold Futurty")).includes("marigold futurity"), "draft event");
});
await check("a member is found by a close spelling, on the same card as the search shows", async () => {
  const them = await named("Marlowe", "Quillfeather");
  const me = await member();
  await as("authenticated", me);
  const [hit] = await near("Marlow Quilfeather");
  const [exact] = await rows(`select * from horsegpt.member_search_handles($1)`, ["Marlowe Quillfeather"]);
  expect(hit?.user_id === them, "found");
  expect(JSON.stringify(hit) === JSON.stringify(exact), "same card as the exact search");
  expect((await near("Zzqx Vvkj")).length === 0, "nothing close");
});
await check("young riders and people who blocked me stay out of close spellings", async () => {
  const young = await named("Marlowe", "Quillfeather", "2099-01-01");
  const blocker = await named("Marlowe", "Quillfeathers");
  const me = await member();
  await insert("blocks", { blocker, blocked: me });
  await as("authenticated", me);
  const found = (await near("Marlow Quilfeather")).map((r) => r.user_id);
  expect(!found.includes(young) && !found.includes(blocker), "neither shows");
});
await check("the Admin setting decides how close is close enough", async () => {
  const me = await member();
  await horse(me, "Copper Lantern");
  await db.query(`update horsegpt.system_settings set value = '90' where key = 'search_spelling_closeness'`);
  await as("authenticated", me);
  expect((await spell("Coper Lantren", ["horse"])).length === 0, "strict");
});
await check("signed out: nothing", async () => {
  await as("anon", null);
  await mustFail(`select horsegpt.search_spelling('copper')`, [], /permission denied/);
  await mustFail(`select * from horsegpt.member_search_near('copper')`, [], /permission denied/);
});
await finish();
