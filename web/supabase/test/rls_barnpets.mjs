// BarnPets: a pet's page can be open to members, but its care, vet and chip notes stay with its people and a sitter while the sit is on.
import { finish } from "./harness/rls-harness.mjs";
import { add, as, asOwner, assert, check, db, farmPeople, one, ownRules, refused, rows, signedIn, tableRules } from "./harness/land-helpers.mjs";

const me = async () => (await one("select auth.uid() as id")).id;
const pet = async (p, farm, more = {}) => add("barnpets_animals", { owner_id: await me(), name: "Test dog", pet_kind: "Dog", visibility: "private", farm_id: farm, ...more });
const care = async (p, farm, more = {}) => add("barnpets_care", { pet_id: (await pet(p, farm)).id, title: "Rabies", done_on: "2026-01-02", ...more });
const notes = async (p, farm) => add("barnpets_private", { pet_id: (await pet(p, farm)).id, chip_number: "985" });
const sees = (t, id, col = "id") => rows(`select 1 from horsegpt.${t} where ${col} = $1`, [id]);
const handled = async (id, handle) => { await asOwner(); await db.query("delete from horsegpt.handles where target_id = $1", [id]); await db.query("insert into horsegpt.handles (handle, target_kind, target_id, owner_id) values ($1, 'member', $2, $2)", [handle, id]); };
const sit = (handle, pets, from, to) => one(`select horsegpt.pet_sit_start($1, $2::uuid[], (now() at time zone 'America/Chicago')::date + $3::int, (now() at time zone 'America/Chicago')::date + $4::int, 'Feed is in the shed', '555-0100', 'America/Chicago') as id`, [handle, pets, from, to]);
const tag = () => `t${Math.random().toString(36).slice(2, 12)}`;

await tableRules("barnpets_animals", { make: pet, change: ["color", "Brown"], removes: ["owner"] });
await tableRules("barnpets_care", { make: care, change: ["notes", "x"] });
await tableRules("barnpets_private", { make: notes, change: ["habits", "Digs"] });
await ownRules("barnpets_animals", pet);
await ownRules("barnpets_care", care);

await check("a member can open an open pet's page and never its care or private notes; a private, blocked or gone pet stays shut until it's lost", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const d = await pet(p, null, { visibility: "members" }), hid = await pet(p, null), gone = await pet(p, null, { visibility: "members", status: "archived" });
  await add("barnpets_care", { pet_id: d.id, title: "Rabies", done_on: "2026-01-02" }); await add("barnpets_private", { pet_id: d.id, chip_number: "985" });
  await signedIn(p.stranger);
  assert(await sees("barnpets_animals", d.id) === 1, "the page is open"); assert(await sees("barnpets_care", d.id, "pet_id") === 0 && await sees("barnpets_private", d.id, "pet_id") === 0, "private notes got out");
  assert(await sees("barnpets_animals", hid.id) === 0 && await sees("barnpets_animals", gone.id) === 0, "a shut page is open");
  assert(await rows("update horsegpt.barnpets_animals set name = 'x' where id = $1", [d.id]) === 0 && await rows("delete from horsegpt.barnpets_animals where id = $1", [d.id]) === 0, "a stranger changed it");
  await refused("insert into horsegpt.barnpets_care (pet_id, title, done_on) values ($1, 'x', current_date)", [d.id], /row-level security/);
  await signedIn(p.owner); await db.query("update horsegpt.barnpets_animals set lost_at = now(), lost_place = 'Creek road' where id = $1", [hid.id]);
  await signedIn(p.stranger); assert(await sees("barnpets_animals", hid.id) === 1, "a lost pet can't be seen");
  await signedIn(p.owner); await db.query("update horsegpt.barnpets_animals set found_at = now() where id = $1", [hid.id]);
  await signedIn(p.stranger); assert(await sees("barnpets_animals", hid.id) === 0, "still open after it's home");
  await asOwner(); await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [p.owner, p.stranger]);
  await signedIn(p.stranger); assert(await sees("barnpets_animals", d.id) === 0, "a blocked member sees it");
});

await check("a sitter sees the care sheet only for the pets shared, only between the days, and only until it's stopped", async () => {
  const p = await farmPeople(), who = tag(); await handled(p.stranger, who); await signedIn(p.owner);
  const d = await pet(p, null), other = await pet(p, null);
  for (const x of [d, other]) await add("barnpets_private", { pet_id: x.id, feed_notes: "Two cups" });
  const later = (await sit(who, [d.id], 1, 3)).id;
  await signedIn(p.stranger); assert(await sees("barnpets_sits", later) === 0 && await sees("barnpets_private", d.id, "pet_id") === 0, "the sheet opened early");
  const ahead = (await db.query("select * from horsegpt.pet_sits_ahead()")).rows; assert(ahead.length === 1 && ahead[0].id === later && ahead[0].owner_id === p.owner && !JSON.stringify(ahead).includes("shed") && !JSON.stringify(ahead).includes("555-0100"), `the coming sit: ${JSON.stringify(ahead)}`);
  await signedIn(p.client); assert(await rows("select * from horsegpt.pet_sits_ahead()") === 0, "someone else sees the coming sit");
  await signedIn(p.owner); const now = (await sit(`@${who}`, [d.id], 0, 0)).id;
  await signedIn(p.stranger); assert(await sees("barnpets_private", d.id, "pet_id") === 1 && await sees("barnpets_animals", d.id) === 1, "the sitter can't see the sheet");
  assert(await sees("barnpets_private", other.id, "pet_id") === 0 && await sees("barnpets_animals", other.id) === 0, "a pet that wasn't shared");
  assert(await rows("update horsegpt.barnpets_private set feed_notes = 'x' where pet_id = $1", [d.id]) === 0 && await rows("update horsegpt.barnpets_sits set house_notes = 'x' where id = $1", [now]) === 0, "the sitter changed it");
  await signedIn(p.client); assert(await sees("barnpets_sits", now) === 0, "someone else sees the sit");
  await signedIn(p.owner); await db.query("update horsegpt.barnpets_sits set stopped_at = now() where id = $1", [now]);
  await signedIn(p.stranger); assert(await sees("barnpets_private", d.id, "pet_id") === 0 && await sees("barnpets_sits", now) === 0, "still open after it was stopped");
  await asOwner(); await db.query("update horsegpt.barnpets_sits set starts_on = current_date - 9, ends_on = current_date - 5 where id = $1", [later]);
  await signedIn(p.stranger); assert(await sees("barnpets_sits", later) === 0 && await sees("barnpets_private", d.id, "pet_id") === 0, "still open after the last day");
});

await check("a sit is only for the member's own pets, a real other member and allowed days, and its people and days can't be changed after", async () => {
  const p = await farmPeople(), who = tag(), mine = tag(); await handled(p.stranger, who); await handled(p.owner, mine);
  await signedIn(p.editor); const theirs = await pet(p, null); await signedIn(p.owner); const d = await pet(p, null);
  const start = "select horsegpt.pet_sit_start($1, $2::uuid[], current_date, current_date + $3::int, '', '', 'America/Chicago')";
  await refused(start, ["nobody-by-that-name", [d.id], 2], /HG_NO_MEMBER/); await refused(start, [mine, [d.id], 2], /HG_NO_MEMBER/);
  await refused(start, [who, [d.id, theirs.id], 2], /HG_NOT_YOURS/); await refused(start, [who, [d.id], 5000], /HG_BAD_VALUE/); await refused(start, [who, [d.id], -9], /HG_BAD_VALUE|check constraint/);
  const s = (await sit(who, [d.id], 0, 2)).id;
  await refused("update horsegpt.barnpets_sits set sitter_id = $2 where id = $1", [s, p.client], /permission denied/); await refused("update horsegpt.barnpets_sits set ends_on = ends_on + 90 where id = $1", [s], /permission denied/);
  await refused("insert into horsegpt.barnpets_sits (sitter_id, pet_ids, starts_on, ends_on) values ($1, $2, current_date, current_date)", [p.stranger, [d.id]], /permission denied/);
  await as("anon", null); await refused(start, [who, [d.id], 2], /permission denied/);
});

await check("a sitter's note goes in the owner's records with the sitter's name, and care done dates the next one", async () => {
  const p = await farmPeople(), who = tag(); await handled(p.stranger, who); await signedIn(p.owner); const d = await pet(p, null);
  const c = await add("barnpets_care", { pet_id: d.id, title: "Heartworm pill", next_due_on: "2026-01-02", every_days: 30 });
  const open = () => rows("select 1 from horsegpt.calendar_events where source_id = $1 and status = 'open'", [c.id]);
  assert(await open() === 1, "it isn't on the calendar");
  await signedIn(p.stranger); const log = "select horsegpt.pet_care_log($1, 'feeding', 'Fed', 'All gone', 'America/Chicago') as id";
  await refused(log, [d.id], /HG_NOT_FOUND/); await refused("select horsegpt.pet_care_done($1)", [c.id], /HG_NOT_FOUND/);
  await signedIn(p.owner); await sit(who, [d.id], 0, 1); await signedIn(p.stranger);
  const n = await one("select owner_id, logged_by from horsegpt.barnpets_care where id = $1", [(await one(log, [d.id])).id]);
  assert(n.owner_id === p.owner && n.logged_by === p.stranger, JSON.stringify(n));
  const next = (await one("select horsegpt.pet_care_done($1) as id", [c.id])).id, x = await one("select next_due_on - done_on as gap, logged_by, owner_id from horsegpt.barnpets_care where id = $1", [next]);
  assert(x.gap === 30 && x.logged_by === p.stranger && x.owner_id === p.owner, JSON.stringify(x));
  await refused("select horsegpt.pet_care_done($1)", [c.id], /HG_NOT_FOUND/);
  await signedIn(p.owner); assert(await open() === 0, "the old day is still open"); assert(await rows("select 1 from horsegpt.calendar_events where source_id = $1 and status = 'open'", [next]) === 1, "the next day isn't on the calendar");
});
await finish();
