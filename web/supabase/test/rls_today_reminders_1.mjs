// Today and Reminders, part 1 of 2: one Done for every horse with Undo, changing a date as a whole, from one day on, or for one day, and clearing missed days.
// Run as the signed-in role. Usage: DATABASE_URL=postgres://... node supabase/test/rls_today_reminders_1.mjs
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";

const addItem = async (cols, vals, params = []) => (await one(`insert into horsegpt.calendar_events (${cols}) values (${vals}) returning id`, params)).id;
const secondHorse = async (name) => (await one(`insert into horsegpt.animals (name, visibility) values ($1, 'private') returning id`, [name])).id;
const alsoOn = (ev, horses) => db.query(`insert into horsegpt.calendar_event_animals (event_id, animal_id) select $1, unnest($2::uuid[])`, [ev, horses]);
const complete = async (ev, args = "") => (await one(`select horsegpt.calendar_complete($1${args}) j`, [ev])).j;
const openOn = (ev, days) => rows(`select occurs_at, original_at from horsegpt.calendar_range(now() - interval '60 days', now() + make_interval(days => $2)) where event_id = $1 and status = 'open' order by 1`, [ev, days]);

/** Everything the change form sends, for a plain daily or one-time item. */
const form = (o) => JSON.stringify({ title: "Item", area_code: "barn", all_day: false, tz: "UTC", visibility: "shared", ...o });
const save = async (ev, at, scope, o) => (await one(`select horsegpt.calendar_save($1, $2, $3, $4) id`, [ev, at, scope, form(o)])).id;

await check("Done on a trim for three horses writes three records, books the next in 8 weeks for all three, and a second tap writes nothing", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const [b, c] = [await secondHorse("SAMPLE TWO"), await secondHorse("SAMPLE THREE")];
  const ev = await addItem("animal_id, area_code, kind, title, starts_at, tz", "$1, 'farrier', 'trim', 'Trim due', now(), 'UTC'", [w.dash]);
  await alsoOn(ev, [w.dash, b, c]);
  await db.query(`insert into horsegpt.event_reminders (event_id, minutes_before) values ($1, 60)`, [ev]);
  const r = await complete(ev);
  eq(r.record_ids.length, 3, "records");
  const recs = await rows(`select kind, title, next_due_on - current_date d, details ->> 'app_kind' k from horsegpt.care_records where calendar_event_id = $1`, [ev]);
  eq(recs.map((x) => [x.kind, x.title, x.d, x.k]), Array(3).fill(["farrier", "Trim", 56, "trim"]), "what each record says");
  eq(await cnt(`select count(*) n from horsegpt.calendar_event_animals where event_id = $1`, [r.next_event_id]), 3, "horses on the next date");
  eq(await cnt(`select count(*) n from horsegpt.event_reminders where event_id = $1`, [r.next_event_id]), 1, "alert on the next date");
  const again = await complete(ev);
  eq([again.duplicate, again.record_id], [true, r.record_id], "second tap");
  eq(await cnt(`select count(*) n from horsegpt.care_records where calendar_event_id = $1`, [ev]), 3, "records after the second tap");
});

await check("Undo takes back the records and the next date; a record someone changed since stays", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ev = await addItem("animal_id, area_code, kind, title, starts_at", "$1, 'dental', 'float', 'Teeth floated', now()", [w.dash]);
  const r = await complete(ev);
  await db.query(`select horsegpt.calendar_complete($1, p_action => 'reopen')`, [ev]);
  eq(await cnt(`select count(*) n from horsegpt.care_records where id = $1`, [r.record_id]), 0, "record gone");
  eq((await one(`select status from horsegpt.calendar_events where id = $1`, [r.next_event_id])).status, "cancelled", "next date gone");
  eq((await one(`select status from horsegpt.calendar_events where id = $1`, [ev])).status, "open", "open again");
  const r2 = await complete(ev);
  await db.query(`update horsegpt.care_records set title = 'Teeth floated, sharp points' where id = $1`, [r2.record_id]);
  await db.query(`select horsegpt.calendar_complete($1, p_action => 'reopen')`, [ev]);
  eq(await cnt(`select count(*) n from horsegpt.care_records where id = $1`, [r2.record_id]), 1, "changed record kept");
});

await check("Done for two of three horses leaves the third due; the day it was done and the next date can be set; no next date when asked", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const [b, c] = [await secondHorse("SAMPLE TWO"), await secondHorse("SAMPLE THREE")];
  const ev = await addItem("animal_id, area_code, kind, title, starts_at, tz", "$1, 'vaccines', 'vaccine', 'Flu shot', now(), 'UTC'", [w.dash]);
  await alsoOn(ev, [w.dash, b, c]);
  const r = (await one(`select horsegpt.calendar_complete($1, p_details => jsonb_build_object('horses', $2::jsonb, 'done_on', (current_date - 2)::text, 'next_on', '', 'product', 'Sample flu')) j`, [ev, JSON.stringify([w.dash, b])])).j;
  eq([r.record_ids.length, r.next_event_id], [2, null], "two records, no next date");
  eq(await one(`select occurred_on - current_date d, details ->> 'product' p, details ? 'horses' h from horsegpt.care_records where id = $1`, [r.record_id]), { d: -2, p: "Sample flu", h: false }, "record");
  eq((await one(`select horsegpt.calendar_range(now() - interval '1 day', now() + interval '1 day') is not null x, (select animal_id from horsegpt.calendar_events where id = $1) a`, [r.rest_event_id])).a, c, "the third horse is still due");
  await mustFail(`select horsegpt.calendar_complete($1, p_details => '{"horses":[]}')`, [r.rest_event_id], /HG_NO_HORSE/);
});

await check("a helper given the job may log it, a stranger may not, and a horse the helper can't edit is only logged through the job", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ev = await addItem("barn_id, animal_id, area_code, kind, title, starts_at, assignees", "$3, $1, 'farrier', 'trim', 'Trim', now(), array[$2::uuid]", [w.dash, w.N.id, w.barn]);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.calendar_complete($1)`, [ev], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.calendar_save($1, now(), 'all', '{}')`, [ev], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.calendar_catch_up($1, now())`, [ev], /HG_NOT_ALLOWED/);
  await as("authenticated", w.N.id);
  await mustFail(`select horsegpt.calendar_save($1, null, 'all', $2)`, [ev, form({ starts_at: new Date().toISOString() })], /HG_NOT_ALLOWED/);
  eq((await complete(ev)).record_ids.length, 1, "job logged");
});

await check("a filter on a horse finds a date by its second horse", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const b = await secondHorse("SAMPLE TWO");
  const ev = await addItem("animal_id, area_code, title, starts_at", "$1, 'health', 'Vet day', now()", [w.dash]);
  await alsoOn(ev, [w.dash, b]);
  eq(await cnt(`select count(*) n from horsegpt.calendar_range(now() - interval '1 day', now() + interval '1 day', p_animals => array[$1::uuid]) where event_id = $2`, [b, ev]), 1, "found");
});

await check("change one day of a daily item: that day moves out on its own, the rest stay", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ev = await addItem("barn_id, area_code, title, starts_at, repeat_freq", "$1, 'barn', 'Item', date_trunc('hour', now()) + interval '1 day', 'daily'", [w.barn]);
  const at = (await openOn(ev, 5))[1].occurs_at;
  const later = new Date(at.getTime() + 3_600_000).toISOString();
  const id = await save(ev, at, "one", { title: "Item, later", starts_at: later, barn_id: w.barn });
  ok(id !== ev, "a new item holds that day");
  eq((await openOn(ev, 5)).map((x) => x.occurs_at.getTime()).includes(at.getTime()), false, "gone from the series");
  eq((await openOn(id, 5)).map((x) => x.occurs_at.toISOString()), [later], "one date at the new time");
});

await check("change a daily item from one day on: earlier days keep their history, later ones follow the new plan, and moved later days don't linger", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ev = await addItem("barn_id, area_code, title, starts_at, repeat_freq, repeat_count", "$1, 'barn', 'Item', date_trunc('hour', now()) - interval '3 days', 'daily', 10", [w.barn]);
  const days = await openOn(ev, 30);
  eq(days.length, 10, "ten days");
  await db.query(`select horsegpt.calendar_complete($1, $2, 'done')`, [ev, days[0].occurs_at]);
  await db.query(`select horsegpt.calendar_complete($1, $2, 'move', $3)`, [ev, days[6].occurs_at, new Date(days[6].occurs_at.getTime() + 1_800_000)]);
  const start = new Date(days[4].occurs_at.getTime() + 7_200_000).toISOString();
  const id = await save(ev, days[4].occurs_at, "from", { starts_at: start, repeat_freq: "daily", repeat_count: 10, barn_id: w.barn });
  ok(id !== ev, "split");
  eq((await openOn(ev, 30)).length, 3, "three open days left on the old plan");
  eq((await openOn(id, 30)).length, 6, "six days on the new plan");
  eq((await one(`select status from horsegpt.calendar_occurrences where event_id = $1 and occurs_at = $2`, [ev, days[0].occurs_at])).status, "done", "history kept");
});

await check("change a one-time date in place: new day, horses and place; a date moved earlier leaves no ghost; bad horse refused", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ev = await addItem("animal_id, area_code, title, starts_at", "$1, 'health', 'Vet', date_trunc('hour', now()) + interval '2 days'", [w.dash]);
  await alsoOn(ev, [w.dash]);
  await as("authenticated", w.X.id);
  const theirs = await secondHorse("SAMPLE STRANGER");
  await as("authenticated", w.O.id);
  const [{ occurs_at: at }] = await openOn(ev, 10);
  const moved = new Date(at.getTime() + 86_400_000);
  await db.query(`select horsegpt.calendar_complete($1, $2, 'move', $3)`, [ev, at, moved]);
  const b = await secondHorse("SAMPLE TWO");
  const next = new Date(at.getTime() + 5 * 86_400_000).toISOString();
  // The screen shows the moved date, so that is the one it sends.
  eq(await save(ev, moved, "one", { area_code: "health", starts_at: next, horses: [b, w.dash] }), ev, "same item");
  eq((await openOn(ev, 30)).map((x) => x.occurs_at.toISOString()), [next], "one date");
  eq((await one(`select animal_id from horsegpt.calendar_events where id = $1`, [ev])).animal_id, w.dash, "the first horse stays first");
  await mustFail(`select horsegpt.calendar_save($1, $2, 'all', $3)`, [ev, next, form({ area_code: "health", starts_at: next, horses: [w.dash, theirs] })], /HG_NOT_ALLOWED/);
  await mustFail(`select horsegpt.calendar_save($1, $2, 'all', $3)`, [ev, next, form({ area_code: "health", starts_at: next, horses: [w.dash], assignees: [w.X.id] })], /HG_BAD_ASSIGNEE/);
});

await check("clearing missed days skips every open one before today, keeps done ones, and only works on something that repeats", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ev = await addItem("barn_id, area_code, title, starts_at, repeat_freq", "$1, 'barn', 'Item', date_trunc('hour', now()) - interval '9 days', 'daily'", [w.barn]);
  const days = await openOn(ev, 2);
  await db.query(`select horsegpt.calendar_complete($1, $2, 'done')`, [ev, days[2].occurs_at]);
  eq((await one(`select horsegpt.calendar_catch_up($1, now() - interval '1 hour') n`, [ev])).n, 8, "skipped");
  ok((await openOn(ev, 2))[0].occurs_at.getTime() > Date.now() - 3_700_000, "nothing old is open");
  eq((await one(`select status from horsegpt.calendar_occurrences where event_id = $1 and occurs_at = $2`, [ev, days[2].occurs_at])).status, "done", "done stays done");
  const once = await addItem("barn_id, area_code, title, starts_at", "$1, 'barn', 'Once', now()", [w.barn]);
  await mustFail(`select horsegpt.calendar_catch_up($1, now())`, [once], /HG_NOT_REPEATING/);
});

await check("one item's screen: names, what I may do, missed days, dates to come, who did the last ones; nothing for a stranger", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ev = await addItem("barn_id, animal_id, area_code, title, starts_at, repeat_freq, assignees", "$1, $2, 'barn', 'Item', date_trunc('hour', now()) - interval '3 days', 'daily', array[$3::uuid]", [w.barn, w.dash, w.N.id]);
  const days = await openOn(ev, 1);
  const get = async (at = null) => (await one(`select horsegpt.calendar_item($1, $2) j`, [ev, at])).j;
  await as("authenticated", w.N.id);
  await db.query(`select horsegpt.calendar_complete($1, $2)`, [ev, days[0].occurs_at]);
  const n = await get();
  eq([n.can_do, n.mine, n.missed, n.next.length, n.horses[0].id, n.people[0].id], [true, false, 2, 4, w.dash, w.N.id], "as the helper");
  eq([n.history.length, n.history[0].status, Boolean(n.history[0].by)], [1, "done", true], "history");
  eq((await get(days[0].occurs_at)).status, "done", "a day in the past");
  eq((await get(new Date(Date.now() + 1234567))).occurs_at, n.occurs_at, "a day it doesn't fall on opens the one that matters now");
  await as("authenticated", w.O.id);
  eq((await get()).can_change, true, "the owner may change it");
  await as("authenticated", w.X.id);
  eq(await get(), null, "a stranger");
});

await check("some horses done on one day of a repeating item: the rest stay due that day", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const b = await secondHorse("SAMPLE TWO");
  const ev = await addItem("animal_id, area_code, title, starts_at, repeat_freq", "$1, 'barn', 'Item', date_trunc('hour', now()), 'daily'", [w.dash]);
  await alsoOn(ev, [w.dash, b]);
  const r = (await one(`select horsegpt.calendar_complete($1, p_details => jsonb_build_object('horses', $2::jsonb)) j`, [ev, JSON.stringify([w.dash])])).j;
  eq((await openOn(r.rest_event_id, 3)).length, 1, "one date for the other horse");
  await db.query(`select horsegpt.calendar_complete($1, p_action => 'reopen')`, [ev]);
  eq((await openOn(r.rest_event_id, 3)).length, 0, "Undo takes it back");
});

const leaves = async (w, who) => { await asOwner(); await db.query("update horsegpt.barn_members set removed_at = now() where barn_id = $1 and user_id = $2", [w.barn, who.id]); };

await check("Done still books the next date when a helper on it has left the barn: they are left off, with their alert, and the others stay", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ev = await addItem("barn_id, animal_id, area_code, kind, title, starts_at, assignees", "$1, $2, 'farrier', 'trim', 'Trim', now(), array[$3, $4]::uuid[]", [w.barn, w.dash, w.N.id, w.S.id]);
  await db.query("select horsegpt.calendar_alerts_set($1, '{60}', '{app}', false, $2)", [ev, [w.N.id, w.S.id]]);
  await leaves(w, w.N);
  await as("authenticated", w.O.id);
  const r = await complete(ev);
  ok(r.next_event_id, "a next date");
  await asOwner();
  eq((await one("select assignees from horsegpt.calendar_events where id = $1", [r.next_event_id])).assignees, [w.S.id], "who does the next one");
  const who = (await rows("select user_id from horsegpt.event_reminders where event_id = $1", [r.next_event_id])).map((x) => x.user_id).sort();
  eq(who, [w.O.id, w.S.id].sort(), "whose alerts go along");
});

await check("some horses done with a helper who has left, and one day changed: both copies work", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const b = await secondHorse("SAMPLE TWO");
  const ev = await addItem("barn_id, animal_id, area_code, title, starts_at, repeat_freq, assignees", "$1, $2, 'barn', 'Item', date_trunc('hour', now()), 'daily', array[$3::uuid]", [w.barn, w.dash, w.N.id]);
  await alsoOn(ev, [w.dash, b]);
  const [, day] = await openOn(ev, 3);
  await leaves(w, w.N);
  await as("authenticated", w.O.id);
  const r = (await one("select horsegpt.calendar_complete($1, p_details => jsonb_build_object('horses', $2::jsonb)) j", [ev, JSON.stringify([w.dash])])).j;
  eq((await one("select assignees from horsegpt.calendar_events where id = $1", [r.rest_event_id])).assignees, [], "the horse still due");
  const id = await save(ev, day.occurs_at, "one", { starts_at: day.occurs_at.toISOString(), barn_id: w.barn, horses: [w.dash, b] });
  ok(id !== ev, "one day changed");
});

await check("being given the job logs a horse only when someone else made the date and may still change that horse", async () => {
  const w = await world();
  // N works in the barn and can edit its horses, but not their health. Giving yourself the job doesn't open health.
  await as("authenticated", w.N.id);
  const own = await addItem("barn_id, animal_id, area_code, kind, title, starts_at, assignees", "$1, $2, 'barn', 'vaccine', 'Shots', now(), array[$3::uuid]", [w.barn, w.dash, w.N.id]);
  eq((await complete(own)).record_ids, [], "a job I gave myself");
  await as("authenticated", w.O.id);
  const given = await addItem("barn_id, animal_id, area_code, kind, title, starts_at, assignees", "$1, $2, 'barn', 'vaccine', 'Shots', now(), array[$3::uuid]", [w.barn, w.dash, w.N.id]);
  await as("authenticated", w.N.id);
  eq((await complete(given)).record_ids.length, 1, "a job the owner gave me");
  // M made this one, and has left since: that yes is gone.
  await as("authenticated", w.M.id);
  const old = await addItem("barn_id, animal_id, area_code, kind, title, starts_at, assignees", "$1, $2, 'barn', 'vaccine', 'Shots', now(), array[$3::uuid]", [w.barn, w.dash, w.N.id]);
  await leaves(w, w.M);
  await as("authenticated", w.N.id);
  eq((await complete(old)).record_ids, [], "a job from someone who has left");
});

await check("a health date closes only with a record someone had the right to write, and only with real days", async () => {
  const w = await world();
  const cols = "barn_id, animal_id, area_code, kind, title, starts_at, record_kind, visibility, assignees", vals = "$1, $2, 'vaccines', 'vaccine', 'Shots', now(), 'vaccine', $4, array[$3::uuid]";
  await as("authenticated", w.M.id);
  const old = await addItem(cols, vals, [w.barn, w.dash, w.N.id, "shared"]);
  await leaves(w, w.M);
  await as("authenticated", w.N.id);
  await mustFail("select horsegpt.calendar_complete($1)", [old], /HG_NOT_ALLOWED/);
  await asOwner();
  eq((await one("select status from horsegpt.calendar_events where id = $1", [old])).status, "open", "still open");
  await as("authenticated", w.O.id);
  for (const d of [{ done_on: "-infinity" }, { done_on: "0001-01-01" }, { next_on: "infinity" }, { next_on: "5000000-01-01" }]) {
    await mustFail("select horsegpt.calendar_complete($1, p_details => $2)", [old, JSON.stringify(d)], /HG_BAD_DATE/);
  }
  eq((await complete(old)).record_ids.length, 1, "the owner can");
});

await check("a helper who has left the barn can't mark the job done or clear its missed days", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ev = await addItem("barn_id, animal_id, area_code, kind, title, starts_at, repeat_freq, assignees", "$1, $2, 'farrier', 'trim', 'Trim', now() - interval '3 days', 'daily', array[$3::uuid]", [w.barn, w.dash, w.N.id]);
  await leaves(w, w.N);
  await as("authenticated", w.N.id);
  await mustFail("select horsegpt.calendar_complete($1)", [ev], /HG_NOT_ALLOWED/);
  await mustFail("select horsegpt.calendar_catch_up($1, now())", [ev], /HG_NOT_ALLOWED/);
  eq((await one("select horsegpt.calendar_item($1) j", [ev])).j.can_do, false, "no Done button");
});

await check("a horse I can't see is not named, stays due when I tap Done, and stays on the date when I change it", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const hidden = await secondHorse("SAMPLE HIDDEN");
  const ev = await addItem("barn_id, animal_id, area_code, kind, title, starts_at, tz", "$1, $2, 'farrier', 'trim', 'Trim', date_trunc('hour', now()), 'UTC'", [w.barn, w.dash]);
  await alsoOn(ev, [w.dash, hidden]);
  const names = async () => (await one("select horsegpt.calendar_item($1) j", [ev])).j.horses.map((h) => h.id);
  eq(await names(), [w.dash, hidden], "the owner sees both");
  await as("authenticated", w.S.id);
  eq(await names(), [w.dash], "the barn's staff");
  const at = (await one("select starts_at from horsegpt.calendar_events where id = $1", [ev])).starts_at.toISOString();
  await save(ev, at, "all", { title: "Trim, bring the file", area_code: "farrier", starts_at: at, barn_id: w.barn, horses: [w.dash] });
  await asOwner();
  eq(await cnt("select count(*) n from horsegpt.calendar_event_animals where event_id = $1", [ev]), 2, "both still on it");
  await as("authenticated", w.S.id);
  const r = await complete(ev);
  eq(r.record_ids.length, 1, "one record");
  await asOwner();
  eq((await one("select animal_id from horsegpt.calendar_events where id = $1", [r.rest_event_id])).animal_id, hidden, "the other stays due");
});

await check("signed-out visitors and members can't call the inside pieces", async () => {
  await asOwner();
  for (const role of ["anon", "authenticated"]) {
    for (const q of ["horsegpt._event_copy(gen_random_uuid(), now(), '{}', 'one', now())", "horsegpt._event_copied(gen_random_uuid(), gen_random_uuid(), 'one', now())", "horsegpt._alerts_stop(gen_random_uuid(), now(), null)", "horsegpt._event_horses(gen_random_uuid())",
      "horsegpt._event_still(gen_random_uuid(), null, null, null, null, '{}', 'shared')", "horsegpt._alert_open(gen_random_uuid(), gen_random_uuid(), now())"]) {
      await as(role, role === "anon" ? null : "00000000-0000-4000-8000-000000000001");
      await mustFail(`select ${q}`, [], /permission denied/);
    }
  }
});

await finish();
