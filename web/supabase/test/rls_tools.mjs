// Tools: a stall card's choices belong to the member who made them, only for a horse they may see, and units_saved answers only the caller.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_tools.mjs
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/profiles_social-helpers.mjs";

const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const count = async (sql, params) => (await db.query(sql, params)).rowCount;
const same = (got, want, what) => { if (got !== want) throw new Error(`${what}: ${got}, expected ${want}`); };
const horseOf = async (owner) => {
  await asOwner();
  return (await one("insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Card Test Horse', 'private') returning id", [owner])).id;
};
const ADD = "insert into horsegpt.stall_cards (animal_id, notes) values ($1, 'No penicillin') returning id";

await check("a member saves, changes and removes their own stall card", async () => {
  const uid = await member();
  const horse = await horseOf(uid);
  await as("authenticated", uid);
  const { id } = await one(ADD, [horse]);
  same(await count("update horsegpt.stall_cards set notes = 'Kicks', qr = 'none' where id = $1", [id]), 1, "changed");
  same((await one("select notes from horsegpt.stall_cards where id = $1", [id])).notes, "Kicks", "kept");
  await mustFail(ADD, [horse], /duplicate key/);
  same(await count("delete from horsegpt.stall_cards where id = $1", [id]), 1, "removed");
});

await check("nobody else sees, changes or removes it, and signed-out people can't read the table", async () => {
  const [a, b] = [await member(), await member()];
  const horse = await horseOf(a);
  await as("authenticated", a);
  const { id } = await one(ADD, [horse]);
  await as("authenticated", b);
  same(await count("select 1 from horsegpt.stall_cards where id = $1", [id]), 0, "seen");
  same(await count("update horsegpt.stall_cards set notes = 'x' where id = $1", [id]), 0, "changed");
  same(await count("delete from horsegpt.stall_cards where id = $1", [id]), 0, "removed");
  await as("anon", null);
  await mustFail("select 1 from horsegpt.stall_cards", [], /permission denied/);
});

await check("no card for a horse you can't see, or in someone else's name", async () => {
  const [a, b] = [await member(), await member()];
  const horse = await horseOf(a);
  await as("authenticated", b);
  await mustFail(ADD, [horse], /row-level security/);
  const mine = await horseOf(b);
  await as("authenticated", b);
  await mustFail("insert into horsegpt.stall_cards (user_id, animal_id) values ($1, $2)", [a, mine], /row-level security/);
  await one(ADD, [mine]);
  await mustFail("update horsegpt.stall_cards set animal_id = $1 where animal_id = $2", [horse, mine], /row-level security/);
});

await check("the card keeps its limits and goes with the horse", async () => {
  const uid = await member();
  const horse = await horseOf(uid);
  await as("authenticated", uid);
  await mustFail("insert into horsegpt.stall_cards (animal_id, notes) values ($1, repeat('x', 301))", [horse], /check constraint/);
  await mustFail("insert into horsegpt.stall_cards (animal_id, qr) values ($1, 'link')", [horse], /check constraint/);
  await mustFail("insert into horsegpt.stall_cards (animal_id, contact_ids) values ($1, $2)", [horse, Array.from({ length: 21 }, () => randomUUID())], /check constraint/);
  const { id } = await one(ADD, [horse]);
  await asOwner();
  await db.query("delete from horsegpt.animals where id = $1", [horse]);
  same(await count("select 1 from horsegpt.stall_cards where id = $1", [id]), 0, "left behind");
});

await check("units_saved is empty until the member picks, then answers only for them", async () => {
  const [a, b] = [await member(), await member()];
  await as("authenticated", a);
  same((await one("select horsegpt.units_saved() u")).u, null, "before");
  await db.query(`select horsegpt.settings_set('{"units":"metric"}'::jsonb)`);
  same((await one("select horsegpt.units_saved() u")).u, "metric", "after");
  await as("authenticated", b);
  same((await one("select horsegpt.units_saved() u")).u, null, "someone else");
  await as("anon", null);
  await mustFail("select horsegpt.units_saved()", [], /permission denied/);
});

await check("Download my data holds a member's own stall cards, layouts and emergency contacts, and nobody else's", async () => {
  const [a, b] = [await member(), await member()];
  const horse = await horseOf(a);
  const mine = async (who) => { await as("authenticated", who); return (await one("select horsegpt.my_data_export() x")).x; };
  await as("authenticated", a);
  await one(ADD, [horse]);
  await one("insert into horsegpt.arena_layouts (name, kind, width, length) values ('Home pen', 'barrels', 130, 260) returning id");
  await db.query("select horsegpt.emergency_contact_save(p_name => 'Sample Vet', p_phone => '555-0100', p_relation => 'Vet')");
  const got = await mine(a);
  same(got.stall_cards?.[0]?.notes, "No penicillin", "stall card");
  same(got.arena_layouts?.[0]?.name, "Home pen", "layout");
  same(got.emergency_contacts?.[0]?.name, "Sample Vet", "contact");
  same(["stall_cards", "arena_layouts", "emergency_contacts"].some((k) => "user_id" in got[k][0]), false, "ids left out");
  same(Array.isArray(got.outside_entries ?? got.shows_entered_elsewhere) && Array.isArray(got.office_notices_sent), true, "Events and the Producer Office still in it");
  const other = await mine(b);
  same(["stall_cards", "arena_layouts", "emergency_contacts"].map((k) => other[k].length).join(), "0,0,0", "someone else");
  await mustFail("select horsegpt.tools_my_data()", [], /permission denied/);
  await as("anon", null);
  await mustFail("select horsegpt.tools_my_data()", [], /permission denied/);
});
await finish();
