// Messages M10 / W21 (20261219122000_horsegpt_messages_location_checkin.sql): pins and live location in a
// conversation (outsiders see nothing; stopping ends it and deletes its points), and Check In (missed one alerts the
// contact once with the last known spot; nobody else can read it).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_location.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
async function pair() {
  const [a, b, out] = [await member(), await member(), await member()];
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  return { a, b, out, t };
}

await check("location pin: the other member sees it, an outsider doesn't; live time must be an Admin choice", async () => {
  const { a, b, out, t } = await pair();
  await as("authenticated", a);
  const m = (await one(`select horsegpt.dm_location_share($1, 32.1, -97.2, 'Barn 4') id`, [t])).id;
  await mustFail(`select horsegpt.dm_location_share($1, 32.1, -97.2, null, 7)`, [t], /HG_BAD_TIME/);
  await as("authenticated", b);
  const l = (await rows(`select * from horsegpt.dm_locations_for($1)`, [[m]]))[0];
  assert(l && l.kind === "pin" && l.label === "Barn 4" && !l.mine, "pin wrong");
  await as("authenticated", out);
  assert((await rows(`select * from horsegpt.dm_locations_for($1)`, [[m]])).length === 0, "outsider sees location");
});

await check("live location: updates by the sharer only; stopping early ends it and deletes every point (BL-ST-108)", async () => {
  const { a, b, t } = await pair();
  await as("authenticated", a);
  const m = (await one(`select horsegpt.dm_location_share($1, 32.1, -97.2, null, 15) id`, [t])).id;
  assert((await one(`select horsegpt.dm_location_update($1, 32.2, -97.3) ok`, [m])).ok === true, "update refused");
  await as("authenticated", b);
  assert((await one(`select horsegpt.dm_location_update($1, 0, 0) ok`, [m])).ok === false, "other member moved it");
  await mustFail(`select horsegpt.dm_location_stop($1)`, [m], /Not found/);
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_location_stop($1)`, [m]);
  await asOwner();
  const left = await one(`select (select count(*) from horsegpt_lockbox.dm_location_points p join horsegpt_lockbox.dm_locations l on l.id = p.location_id where l.message_id = $1) n,
                          (select lat from horsegpt_lockbox.dm_locations where message_id = $1) lat`, [m]);
  assert(Number(left.n) === 0 && left.lat === null, "points kept after stop");
});

await check("live location that runs out: the job deletes its points and spot", async () => {
  const { a, t } = await pair();
  await as("authenticated", a);
  const m = (await one(`select horsegpt.dm_location_share($1, 32.1, -97.2, null, 15) id`, [t])).id;
  await db.query(`select horsegpt.dm_location_update($1, 32.2, -97.3)`, [m]);
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_locations set expires_at = now() - interval '1 minute' where message_id = $1`, [m]);
  await as("service_role", null);
  await db.query(`select horsegpt.dm_locations_run()`);
  await asOwner();
  const n = await one(`select count(*) n from horsegpt_lockbox.dm_location_points p join horsegpt_lockbox.dm_locations l on l.id = p.location_id where l.message_id = $1`, [m]);
  assert(Number(n.n) === 0, "points kept past expiry");
});

await check("Check In: missed one alerts the contact once with the last spot; I'm OK after tells them; outsiders see nothing (BL-ST-107)", async () => {
  const { a, b, out } = await pair();
  await as("authenticated", a);
  const id = (await one(`select horsegpt.checkin_start($1, now() + interval '1 hour', 'destination', 'Home barn') id`, [b])).id;
  await db.query(`select horsegpt.checkin_ping($1, 31.5, -96.9)`, [id]);
  await as("authenticated", b);
  let v = (await rows(`select * from horsegpt.checkin_view($1)`, [id]))[0];
  assert(v && v.last_lat === null, "contact sees the spot before an alert");
  await asOwner();
  await db.query(`update horsegpt_lockbox.checkins set due_at = now() - interval '1 hour' where id = $1`, [id]);
  await as("service_role", null);
  const n1 = (await one(`select horsegpt.checkins_run() n`)).n;
  const n2 = (await one(`select horsegpt.checkins_run() n`)).n;
  assert(n1 === 1 && n2 === 0, `alerted ${n1}/${n2}`);
  await as("authenticated", b);
  v = (await rows(`select * from horsegpt.checkin_view($1)`, [id]))[0];
  assert(v.status === "alerted" && v.last_lat === 31.5, "contact can't see the last spot after the alert");
  await as("authenticated", out);
  assert((await rows(`select * from horsegpt.checkin_view($1)`, [id])).length === 0, "outsider reads Check In");
  await as("authenticated", a);
  await db.query(`select horsegpt.checkin_close($1, true)`, [id]);
  await asOwner();
  const k = await one(`select (select count(*) from horsegpt.notifications where user_id = $1 and kind = 'checkin_missed') m,
                       (select count(*) from horsegpt.notifications where user_id = $1 and kind = 'checkin_ok') o`, [b]);
  assert(Number(k.m) === 1 && Number(k.o) === 1, "alerts wrong");
});

await finish();
