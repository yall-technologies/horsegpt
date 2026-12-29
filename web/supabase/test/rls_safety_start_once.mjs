// The same Start sent twice is one ride check-in (migration 20261225139940).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_safety_start_once.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, rows, one, cnt, eq, world } from "./harness/barn_care-helpers.mjs";

let tries = 0; // each Start here is a newer try, unless the test says which one it is
const send = (hours, watchers, animal, key, number = ++tries) =>
  one(`select id, round(extract(epoch from expected_back_at - now()) / 3600)::int hours from horsegpt.safety_start(now() + make_interval(hours => $1), $2, $3, $4, $5)`, [hours, watchers, animal, key, number]);
const start = async (...a) => (await send(...a)).id;
const mine = async (w) => {
  await asOwner();
  const r = await rows(`select id, status, watcher_ids, animal_id, round(extract(epoch from expected_back_at - now()) / 3600)::int hours
    from horsegpt_lockbox.safety_checkins where user_id = $1 order by started_at, id`, [w.S.id]);
  await as("authenticated", w.S.id);
  return r;
};

await check("the same Start again gives the same check-in, with the newest picks, and the watchers see one ride", async () => {
  const w = await world();
  const key = randomUUID();
  await as("authenticated", w.S.id);
  const first = await start(1, [w.O.id], null, key);
  eq(await start(5, [w.O.id, w.C.id], w.dash, key), first, "a second check-in");
  eq((await mine(w)).map((r) => [r.id, r.status, r.watcher_ids.length, r.animal_id, r.hours]), [[first, "active", 2, w.dash, 5]], "newest picks");
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.safety_watching()`), 1, "watcher sees two rides");
  await as("authenticated", w.S.id);
  await db.query(`select horsegpt.safety_done($1)`, [first]);
  await asOwner();
  await db.query(`update horsegpt_lockbox.safety_checkins set expected_back_at = now() - interval '1 minute' where user_id = $1`, [w.S.id]);
  eq((await one(`select horsegpt.care_tick() j`)).j.safety_alerts, 0, "told not back after the rider was back");
});

await check("another Start, an ended ride, a late ride and a call for help are never taken over", async () => {
  const w = await world();
  const key = randomUUID();
  await as("authenticated", w.S.id);
  const a = await start(1, [w.O.id], null, key);
  const other = await start(1, [w.O.id], null, randomUUID());
  eq(a === other, false, "another key took the ride over");
  await db.query(`select horsegpt.safety_done($1)`, [a]);
  const b = await start(1, [w.O.id], null, key);
  eq(b === a, false, "an ended ride came back");
  await db.query(`select horsegpt.safety_alert_now($1)`, [b]);
  const c = await start(1, [w.O.id], null, key);
  eq(c === b, false, "a call for help was written over");
  await asOwner();
  await db.query(`update horsegpt_lockbox.safety_checkins set expected_back_at = now() - interval '1 minute' where id = $1`, [c]);
  await one(`select horsegpt.care_tick() j`);
  await as("authenticated", w.S.id);
  const d = await start(1, [w.O.id], null, key);
  eq(d === c, false, "a late ride was written over");
  const by = Object.fromEntries((await mine(w)).map((r) => [r.id, r.status]));
  eq([by[a], by[b], by[c], by[d]], ["done", "alert", "overdue", "active"], "statuses");
});

await check("a first try that lands after a newer one changes nothing, and starts nothing once that ride has ended", async () => {
  const w = await world();
  const key = randomUUID();
  await as("authenticated", w.S.id);
  const second = await send(1, [w.C.id], null, key, 2);
  eq(await send(5, [w.O.id], w.dash, key, 1), { id: second.id, hours: 1 }, "the late try is told what is really on");
  eq((await mine(w)).map((r) => [r.id, r.status, r.watcher_ids, r.animal_id, r.hours]), [[second.id, "active", [w.C.id], null, 1]], "the newer picks were written over");
  await db.query(`select horsegpt.safety_done($1)`, [second.id]);
  await mustFail(`select horsegpt.safety_start(now() + interval '5 hours', $1, null, $2, 1)`, [[w.O.id], key], /HG_LATE_TRY/);
  eq((await mine(w)).map((r) => r.status), ["done"], "a late try started a ride nobody can end");
  eq((await send(3, [w.O.id], null, key, 3)).hours, 3, "a newer tap still starts");
  // The newest ride is late, or its rider called for help: a late try leaves both alone.
  const [ride] = (await mine(w)).filter((r) => r.status === "active");
  for (const status of ["overdue", "alert"]) {
    await asOwner();
    await db.query(`update horsegpt_lockbox.safety_checkins set status = $2 where id = $1`, [ride.id, status]);
    await as("authenticated", w.S.id);
    await mustFail(`select horsegpt.safety_start(now() + interval '5 hours', $1, null, $2, 2)`, [[w.C.id], key], /HG_LATE_TRY/);
    eq((await mine(w)).filter((r) => r.id === ride.id).map((r) => [r.status, r.hours]), [[status, 3]], `a late try touched a ride that is ${status}`);
  }
});

await check("nobody else's key reaches a ride, a refused try changes nothing, and signed-out callers are shut out", async () => {
  const w = await world();
  const key = randomUUID();
  await as("authenticated", w.S.id);
  const a = await start(2, [w.O.id], null, key);
  await as("authenticated", w.O.id);
  eq((await start(1, [w.S.id], null, key)) === a, false, "another member took the ride over");
  await as("authenticated", w.S.id);
  const again = `select horsegpt.safety_start(now() + interval '1 hour', $1, null, $2, 99)`;
  await mustFail(again, [[w.S.id], key], /HG_WATCHERS/);
  await mustFail(again, [[], key], /HG_WATCHERS/);
  await mustFail(`select horsegpt.safety_start(now() - interval '1 hour', $1, null, $2, 99)`, [[w.O.id], key], /HG_TIME/);
  eq((await mine(w)).map((r) => [r.id, r.status, r.hours]), [[a, "active", 2]], "a refused try left a mark");
  await as("anon", null);
  await mustFail(again, [[w.O.id], key], /permission denied/);
});

await check("without a key, and through the older function, each Start is its own as before", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  const ids = [await start(1, [w.O.id], null, null), await start(1, [w.O.id], null, null),
    (await one(`select horsegpt.safety_start(p_expected_back => now() + interval '1 hour', p_watchers => $1, p_animal => null) id`, [[w.O.id]])).id];
  eq(new Set(ids).size, 3, "older starts were joined");
});

await finish();
