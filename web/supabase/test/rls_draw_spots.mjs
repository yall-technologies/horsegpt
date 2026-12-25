// One draw spot per entry, with many people at once on real connections (migration 20261224208000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_draw_spots.mjs
import pg from "pg";
import { ownCopy } from "./harness/own-copy.mjs";

// The crowd saves for real, so it works in its own copy of the database, dropped at the end.
const copy = await ownCopy("draw_spots");
const { check, db, as, asOwner, mustFail, finish } = await import("./harness/rls-harness.mjs");
const { q, one, expect, member, producer, event, enter } = await import("./harness/horses_results-helpers.mjs");

const RIDERS = 500, DRAWS = 12, LINES = 40;
const spots = (cls) => q(`select draw_position p from horsegpt.entries where class_id = $1 and status not in ('scratched', 'cancelled')`, [cls]);
const whole = (rows, count) => rows.length === count && new Set(rows.map((r) => r.p)).size === count && !rows.some((r) => r.p === null);

await check("a late entry goes to the end, with the next time slot", async () => {
  const p = await producer(), ev = await event(p);
  await db.query(`update horsegpt.classes set starts_at = '2027-01-09 10:00+00' where id = $1`, [ev.cls]);
  for (let i = 0; i < 3; i++) await enter(await member(), ev);
  await as("authenticated", p);
  await db.query(`select horsegpt.producer_draw_class($1, 1, 60)`, [ev.cls]);
  await db.query(`update horsegpt.classes set status = 'open' where id = $1`, [ev.cls]);
  const late = await enter(await member(), ev);
  const row = await one(`select draw_position p, ride_at t from horsegpt.entries where id = $1`, [late]);
  expect(row.p === 4 && row.t.toISOString() === "2027-01-09T10:03:00.000Z", JSON.stringify(row));
});

await check("an entry brought back keeps its spot while it is free, and goes to the end once it is taken", async () => {
  const p = await producer(), ev = await event(p), ids = [];
  for (let i = 0; i < 3; i++) ids.push(await enter(await member(), ev));
  await as("authenticated", p);
  await db.query(`select horsegpt.producer_draw_class($1, 1)`, [ev.cls]);
  const first = (await one(`select id from horsegpt.entries where class_id = $1 and draw_position = 1`, [ev.cls])).id;
  const say = (s) => db.query(`update horsegpt.entries set status = $2 where id = $1`, [first, s]);
  await say("scratched"); await say("entered");
  expect((await one(`select draw_position p from horsegpt.entries where id = $1`, [first])).p === 1, "lost a free spot");
  await say("scratched");
  await db.query(`select horsegpt.producer_draw_class($1, 1)`, [ev.cls]);
  await say("entered");
  expect(whole(await spots(ev.cls), 3), "spots doubled after a new draw");
  expect((await one(`select draw_position p from horsegpt.entries where id = $1`, [first])).p === 3, "not at the end");
});

await check("the database refuses the same spot twice, even from the show office", async () => {
  const p = await producer(), ev = await event(p);
  for (let i = 0; i < 2; i++) await enter(await member(), ev);
  await as("authenticated", p);
  await db.query(`select horsegpt.producer_draw_class($1, 1)`, [ev.cls]);
  await mustFail(`update horsegpt.entries set draw_position = 1 where class_id = $1`, [ev.cls], /entries_one_spot/);
});

// From here the rows are saved, because separate connections can't see each other's unsaved work.
await db.query("begin");
const office = await producer(), show = await event(office, { maxHorses: 1 }), riders = [];
for (let i = 0; i < RIDERS; i++) riders.push(await member());
await asOwner();
await db.query("commit");
const lines = await Promise.all(Array.from({ length: LINES }, async () => {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  return c;
}));
async function run(c, uid, sql, params) {
  await c.query("begin");
  try {
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
    await c.query("set local role authenticated");
    await c.query(sql, params);
    await c.query("commit");
    return null;
  } catch (e) { await c.query("rollback"); return e.message; }
}
async function allAtOnce(jobs) {
  const said = [];
  await Promise.all(lines.map(async (c) => { for (let j = jobs.shift(); j; j = jobs.shift()) said.push(await run(c, ...j)); }));
  return said.filter(Boolean);
}
const ENTER = "insert into horsegpt.entries (event_id, class_id, rider_name, horse_name) values ($1, $2, 'Rider', 'Horse')";
const entry = (uid) => [uid, ENTER, [show.event, show.cls]];
const draw = () => [office, "select horsegpt.producer_draw_class($1, 1)", [show.cls]];
const reopen = () => db.query("update horsegpt.classes set status = 'open' where id = $1", [show.cls]);

await check(`${RIDERS} riders and ${DRAWS} draws at once: no error but "entries closed", no spot twice, nobody without one`, async () => {
  const half = riders.slice(0, RIDERS / 2), rest = riders.slice(RIDERS / 2);
  expect((await allAtOnce(half.map(entry))).length === 0, "an entry failed before the draw");
  const mixed = rest.flatMap((uid, i) => (i % Math.floor(rest.length / DRAWS) === 0 ? [draw(), entry(uid)] : [entry(uid)]));
  const odd = (await allAtOnce(mixed)).filter((m) => !/HG_ENTRIES_CLOSED/.test(m));
  expect(odd.length === 0, `${odd.length} failed: ${odd[0]}`);
  const rows = await spots(show.cls);
  expect(rows.length >= half.length && whole(rows, rows.length), `${rows.length} entries, ${new Set(rows.map((r) => r.p)).size} spots`);
});
await check("late riders all at once each get their own spot", async () => {
  await db.query("commit"); await reopen();
  const inNow = new Set((await q("select entrant_id from horsegpt.entries where class_id = $1", [show.cls])).map((r) => r.entrant_id));
  const bad = await allAtOnce(riders.filter((r) => !inNow.has(r)).map(entry));
  expect(bad.length === 0, `${bad.length} failed: ${bad[0]}`);
  expect(whole(await spots(show.cls), RIDERS), "a late rider shares or lacks a spot");
});
await check("one rider tapping Enter many times at once gets one entry when one is the limit", async () => {
  await db.query("begin"); const late = await member(); await asOwner(); await db.query("commit");
  const bad = await allAtOnce(Array.from({ length: LINES }, () => entry(late)));
  expect(bad.length === LINES - 1 && bad.every((m) => /HG_MAX_HORSES/.test(m)), `${LINES - bad.length} entries got in: ${bad[0]}`);
});

await Promise.all(lines.map((c) => c.end()));
copy.dropOnExit();
await finish();
