// Calendar dates: only real dates are saved, one odd date can't stop the reminder timer, a date names a horse the member
// can see, and Done writes a care record only for someone with the right to. Run AS the signed-in role; every check rolls back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_calendar_dates.mjs
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, ok, one, world } from "./harness/barn_care-helpers.mjs";

const SOON = "2030-05-02T15:00:00Z";
async function date(user, extra = {}) {
  const row = { created_by: user, area_code: "vaccines", kind: "vaccine", title: "Spring shots", starts_at: SOON, tz: "UTC",
    visibility: "shared", record_kind: "vaccine", ...extra };
  const keys = Object.keys(row);
  return (await one(`insert into horsegpt.calendar_events (${keys.join()}) values (${keys.map((_, i) => `$${i + 1}`).join()}) returning id`,
    Object.values(row))).id;
}
const done = async (id) => (await one(`select horsegpt.calendar_complete($1) j`, [id])).j;
async function records(horse) {
  await asOwner();
  return cnt(`select count(*) n from horsegpt.care_records where animal_id = $1`, [horse]);
}
const refusedDate = (user, extra) => mustFail(
  `insert into horsegpt.calendar_events (created_by, area_code, kind, title, starts_at, ends_at, repeat_until, repeat_freq, visibility)
   values ($1, 'vaccines', 'vaccine', 'Odd', $2, $3, $4, 'daily', 'private')`,
  [user, extra.starts ?? SOON, extra.ends ?? null, extra.until ?? null], /calendar_events_real_dates/);

await check("a date that isn't a real one is refused: start, end, last day and a moved day", async () => {
  const w = await world();
  await as("authenticated", w.X.id);
  await refusedDate(w.X.id, { starts: "-infinity" });
  await refusedDate(w.X.id, { starts: "infinity", ends: "infinity" });
  await refusedDate(w.X.id, { ends: "infinity" });
  await refusedDate(w.X.id, { ends: "290000-01-01" });
  await refusedDate(w.X.id, { until: "infinity" });
  await refusedDate(w.X.id, { until: "5000000-01-01" });
  const id = await date(w.X.id, { visibility: "private" });
  await mustFail(`update horsegpt.calendar_events set starts_at = '-infinity' where id = $1`, [id], /calendar_events_real_dates/);
  await mustFail(`select horsegpt.calendar_complete($1, p_action => 'move', p_move_to => 'infinity')`, [id], /calendar_occurrences_real_dates/);
});

await check("an odd date saved before the rule can't stop the reminder timer for everyone else", async () => {
  const w = await world();
  await asOwner();
  await db.query(`alter table horsegpt.calendar_events drop constraint if exists calendar_events_real_dates`); // rolled back with the check
  const soon = new Date(Date.now() + 3600e3).toISOString();
  const good = await date(w.O.id, { visibility: "private", record_kind: null, starts_at: soon });
  const odd = [{ starts_at: "-infinity" }, { starts_at: "infinity" }, { starts_at: soon, ends_at: "infinity" },
    { starts_at: soon, ends_at: "290000-01-01" }, { starts_at: soon, repeat_until: "5000000-01-01" }];
  for (const o of odd) for (const f of ["none", "hourly", "daily", "weekly", "monthly", "yearly"]) {
    const id = await date(w.X.id, { visibility: "private", record_kind: null, repeat_freq: f, ...o });
    await db.query(`insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel) values ($1, $2, 30, 'app')`, [id, w.X.id]);
  }
  await db.query(`insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel) values ($1, $2, 30, 'app')`, [good, w.O.id]);
  await db.query(`select horsegpt.care_tick()`);
  eq(await cnt(`select count(*) n from horsegpt.care_notifications where event_id = $1`, [good]), 1, "the good reminder");
  eq(await cnt(`select count(*) n from horsegpt.care_notifications where user_id = $1`, [w.X.id]), 0, "the odd ones");
});

await check("a member can't name a horse they can't see on a date, private or changed later", async () => {
  const w = await world();
  await as("authenticated", w.X.id);
  await mustFail(`insert into horsegpt.calendar_events (created_by, animal_id, area_code, kind, title, starts_at, visibility)
    values ($1, $2, 'vaccines', 'vaccine', 'Mine', now(), 'private')`, [w.X.id, w.dash], /HG_NOT_FOUND/);
  const id = await date(w.X.id, { visibility: "private" });
  await mustFail(`update horsegpt.calendar_events set animal_id = $2 where id = $1`, [id, w.dash], /HG_NOT_FOUND/);
  await as("authenticated", w.O.id);
  ok(await date(w.O.id, { animal_id: w.dash, visibility: "private" }), "the owner still can");
});

await check("Done on a private date for a horse the member may only look at adds no record", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await db.query(`update horsegpt.animals set visibility = 'public' where id = $1`, [w.dash]);
  await as("authenticated", w.X.id);
  const id = await date(w.X.id, { animal_id: w.dash, visibility: "private", assignees: [w.X.id] });
  const r = await done(id);
  eq([r.status, r.record_id], ["done", null], "marked done, no record");
  eq(await records(w.dash), 0, "records on the horse");
});

await check("someone taken off the barn can't finish a date they were given", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const given = await date(w.O.id, { animal_id: w.dash, barn_id: w.barn, assignees: [w.S.id] });
  await as("authenticated", w.S.id);
  const own = await date(w.S.id, { animal_id: w.dash, assignees: [w.S.id] });
  await asOwner();
  await db.query(`update horsegpt.barn_members set removed_at = now() where user_id = $1`, [w.S.id]);
  await as("authenticated", w.S.id);
  await mustFail(`select horsegpt.calendar_complete($1)`, [given], /HG_NOT/);
  await mustFail(`select horsegpt.calendar_complete($1)`, [own], /HG_NOT/);
  eq(await records(w.dash), 0, "records on the horse");
});

await check("a helper still on the barn finishes a date they were given, and its record is saved", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const id = await date(w.O.id, { animal_id: w.dash, barn_id: w.barn, assignees: [w.N.id] }); // N can't see health on their own
  await as("authenticated", w.N.id);
  ok((await done(id)).record_id, "the helper's record");
  eq(await records(w.dash), 1, "records on the horse");
});

await check("a date from someone who has left gives a helper no record to write", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  const id = await date(w.S.id, { animal_id: w.dash, barn_id: w.barn, assignees: [w.N.id] });
  await asOwner();
  await db.query(`update horsegpt.barn_members set removed_at = now() where user_id = $1`, [w.S.id]);
  await as("authenticated", w.N.id);
  await mustFail(`select horsegpt.calendar_complete($1)`, [id], /HG_NOT_ALLOWED/);
  await as("authenticated", w.O.id);
  ok((await done(id)).record_id, "the owner can");
});

await finish();
