// HayField: a farm's team shares fields, work, grazing, hay and water by the rights it was given. Dates reach the calendar and come back from it.
import { finish } from "./harness/rls-harness.mjs";
import { add, as, asOwner, assert, check, db, farmPeople, one, ownRules, refused, rows, signedIn, tableRules } from "./harness/land-helpers.mjs";

const field = (p, farm) => add("hayfield_fields", { name: "Test field", farm_id: farm });
const onField = (table, values) => async (p, farm) => add(table, { field_id: (await field(p, farm)).id, ...values });
const job = onField("hayfield_jobs", { title: "Test job", planned_on: "2027-04-01" });
const grazing = onField("hayfield_grazing", { group_name: "Test mares", head: 4, in_on: "2026-05-01" });
const lot = (p, farm) => one("insert into horsegpt.hayfield_lots (owner_id, lot_label, status, farm_id) values (auth.uid(), 'Test hay', 'stored', $1) returning *", [farm]);
const water = (p, farm) => add("hayfield_waters", { name: "Test ditch", kind: "ditch", farm_id: farm });
const log = async (p, farm) => add("hayfield_water_logs", { water_id: (await water(p, farm)).id, on_date: "2026-05-01", reading: 10 });

await tableRules("hayfield_fields", { make: field, change: ["crop", "Brome"] });
await tableRules("hayfield_jobs", { make: job, change: ["product", "Lime"] });
await tableRules("hayfield_grazing", { make: grazing, change: ["grass_out", 3] });
await tableRules("hayfield_lots", { make: lot, change: ["notes", "Dry"], removes: ["owner"] });
await tableRules("hayfield_waters", { make: water, change: ["notes", "Low"] });
await tableRules("hayfield_water_logs", { make: log, change: ["reading", 12] });
await ownRules("hayfield_fields", field);
await ownRules("hayfield_waters", water);

await check("a job can't be moved onto somebody else's field", async () => {
  const p = await farmPeople();
  await signedIn(p.stranger); const theirs = await field(p, null);
  await signedIn(p.owner); const mine = await job(p, null);
  await refused("update horsegpt.hayfield_jobs set field_id = $2 where id = $1", [mine.id, theirs.id], /row-level security/);
});

await check("a planned job is one open calendar item: it moves, closes when done, comes back if undone, and goes with the job", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const j = await job(p, p.farm), item = () => one("select status, barn_id, starts_at at time zone 'America/Chicago' as at, title from horsegpt.calendar_events where source_id = $1 order by (status = 'open') desc limit 1", [j.id]);
  let c = await item();
  assert(c.status === "open" && c.barn_id === p.farm && c.title === "Test job", JSON.stringify(c));
  await db.query("update horsegpt.hayfield_jobs set planned_on = '2027-04-09' where id = $1", [j.id]);
  c = await item(); assert(c.at.getDate() === 9, `moved to ${c.at}`);
  await signedIn(p.viewer); assert(await rows("select 1 from horsegpt.calendar_events where source_id = $1", [j.id]) === 1, "the team should see it on the calendar");
  await signedIn(p.stranger); assert(await rows("select 1 from horsegpt.calendar_events where source_id = $1", [j.id]) === 0, "a stranger sees it");
  await signedIn(p.owner); await db.query("update horsegpt.hayfield_fields set farm_id = null where id = $1", [j.field_id]);
  assert((await item()).barn_id === null, "the job stayed on the farm's calendar after its field left the farm");
  await db.query("update horsegpt.hayfield_jobs set done_on = '2027-04-09' where id = $1", [j.id]);
  assert((await item()).status === "done", "still open");
  await db.query("update horsegpt.hayfield_jobs set done_on = null where id = $1", [j.id]);
  assert((await item()).status === "open", "an undone job should be open again");
  await db.query("delete from horsegpt.hayfield_jobs where id = $1", [j.id]);
  assert(await rows("select 1 from horsegpt.calendar_events where source_id = $1 and status = 'open'", [j.id]) === 0, "left behind");
});

await check("ticking the calendar item marks the job done, and a water turn is logged and dated again", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const j = await job(p, p.farm), w = await add("hayfield_waters", { name: "Turn", next_turn_on: "2026-05-01", turn_every_days: 10, turn_hours: 6, farm_id: p.farm });
  await asOwner();
  await db.query("update horsegpt.calendar_events set status = 'done', done_by = $2 where source_id = any($1)", [[j.id, w.id], p.editor]);
  assert((await one("select done_on from horsegpt.hayfield_jobs where id = $1", [j.id])).done_on !== null, "the job is still open");
  const l = await one("select owner_id, hours from horsegpt.hayfield_water_logs where water_id = $1", [w.id]);
  assert(l?.owner_id === p.editor && Number(l.hours) === 6, JSON.stringify(l));
  assert((await one("select next_turn_on > current_date and next_turn_on <= current_date + 10 and (next_turn_on - date '2026-05-01') % 10 = 0 as ok from horsegpt.hayfield_waters where id = $1", [w.id])).ok, "not dated again");
  assert(await rows("select 1 from horsegpt.calendar_events where source_id = $1 and status = 'open'", [w.id]) === 1, "no next turn on the calendar");
});

await check("a turn is run by the farm's editors only, and the next one is dated from it", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const w = await add("hayfield_waters", { name: "Turn", next_turn_on: "2026-05-01", turn_every_days: 7, turn_hours: 6, farm_id: p.farm });
  await signedIn(p.viewer); await refused("select horsegpt.hay_turn_done($1, '2026-05-01', null)", [w.id], /row-level security/);
  await signedIn(p.stranger); await refused("select horsegpt.hay_turn_done($1, '2026-05-01', null)", [w.id], /HG_NOT_FOUND/);
  await signedIn(p.editor);
  assert((await one("select horsegpt.hay_turn_done($1, '2026-05-01', null) = '2026-05-08' as ok", [w.id])).ok, "next turn");
  assert((await one("select horsegpt.hay_turn_done($1, '2026-05-30', 4) = '2026-06-05' as ok", [w.id])).ok, "a late turn keeps the rotation");
  await as("anon", null); await refused("select horsegpt.hay_turn_done($1, '2026-05-01', null)", [w.id], /permission denied/);
});

await check("Admin's daily limit holds, for each member on their own", async () => {
  const p = await farmPeople();
  await db.query("update horsegpt.system_settings set value = '3' where key = 'hayfield_rows_per_day'");
  await signedIn(p.owner);
  for (let i = 0; i < 3; i++) await field(p, null);
  await refused("insert into horsegpt.hayfield_fields (name) values ('One more')", [], /HG_RATE_LIMIT: 3 a day/);
  await signedIn(p.stranger); await field(p, null);
  assert(await rows("select 1 from horsegpt.land_day_counts") === 1, "a member sees only their own count");
  await refused("update horsegpt.land_day_counts set saved = 0", [], /permission denied/);
});

await check("deleting a field takes its work and grazing, and keeps the hay it made", async () => {
  const p = await farmPeople(); await signedIn(p.owner);
  const f = await field(p, null);
  await add("hayfield_jobs", { field_id: f.id, title: "x", planned_on: "2027-01-01" });
  await db.query("insert into horsegpt.hayfield_lots (owner_id, lot_label, status, field_id) values (auth.uid(), 'Kept', 'stored', $1)", [f.id]);
  await db.query("delete from horsegpt.hayfield_fields where id = $1", [f.id]);
  assert(await rows("select 1 from horsegpt.hayfield_jobs") === 0, "jobs left");
  assert(await rows("select 1 from horsegpt.hayfield_lots where lot_label = 'Kept' and field_id is null") === 1, "the hay went too");
});
await finish();
