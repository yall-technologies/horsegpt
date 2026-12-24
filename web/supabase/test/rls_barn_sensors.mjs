// Barn sensors: alerts kept through a 30-minute drop come in once and in order; 15 silent minutes tell the manager, then the crew.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, rows } from "./harness/wave4-helpers.mjs";

const barnOf = async (owner) => { await asOwner(); return (await one(`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Barn', 'sample-' || substr(gen_random_uuid()::text, 1, 8)) returning id`, [owner])).id; };
const join = async (barn, who, role) => { await asOwner(); await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at) values ($1, $2, $3, now())`, [barn, who, role]); };
const add = async (who, barn, name = "Mare barn") => { await as("authenticated", who); const key = (await one(`select horsegpt.sensor_add($1, $2, 'Water trough') k`, [barn, name])).k; await asOwner(); return { key, id: (await one(`select id from horsegpt.barn_sensors order by created_at desc, id limit 1`)).id }; };
const report = async (key, battery = null, alerts = []) => { await as("service_role", null); return (await one(`select horsegpt.sensor_report($1, $2, $3::jsonb) r`, [key, battery, JSON.stringify(alerts)])).r; };
const silent = async (id, minutes) => { await asOwner(); await db.query(`update horsegpt.barn_sensors set last_seen_at = now() - make_interval(mins => $2) where id = $1`, [id, minutes]); };
const watch = async () => { await as("service_role", null); await db.query(`select horsegpt.sensor_watch()`); };
const bell = async (who, kind) => { await asOwner(); return (await rows(`select title from horsegpt.notifications where user_id = $1 and kind = $2 order by created_at`, [who, kind])).map((r) => r.title); };
const ago = (m) => new Date(Date.now() - m * 60_000).toISOString();

await check("a 30-minute drop: everything kept arrives once, in the order it happened", async () => {
  const owner = await member();
  const s = await add(owner, await barnOf(owner));
  await report(s.key);
  const kept = [{ seq: 3, at: ago(5), title: "Water low" }, { seq: 1, at: ago(29), title: "Gate open" }, { seq: 2, at: ago(18), title: "Gate shut" }];
  assert((await report(s.key, null, kept)).kept === 3, "three new");
  assert((await report(s.key, null, kept)).kept === 0, "sent twice, kept once");
  const got = await bell(owner, "sensor_alert");
  assert(got.join("|") === "Mare barn: Gate open|Mare barn: Gate shut|Mare barn: Water low", got.join("|"));
  const late = await one(`select body from horsegpt.notifications where user_id = $1 and title like '%Gate open'`, [owner]);
  assert(/Happened (28|29|30) minutes ago/.test(late.body), late.body);
});

await check("15 silent minutes tell owner and manager once; the crew hears it only when nobody takes it", async () => {
  const [owner, manager, hand, client] = [await member(), await member(), await member(), await member()];
  const barn = await barnOf(owner);
  await join(barn, manager, "manager"); await join(barn, hand, "staff"); await join(barn, client, "client");
  const s = await add(manager, barn);
  await report(s.key);
  await silent(s.id, 14); await watch();
  assert((await bell(manager, "sensor_quiet")).length === 0, "not before 15");
  await silent(s.id, 15); await watch(); await watch();
  assert((await bell(manager, "sensor_quiet")).length === 1 && (await bell(owner, "sensor_quiet")).length === 1, "each once");
  assert((await bell(hand, "sensor_quiet")).length === 0, "crew not yet");
  await asOwner(); await db.query(`update horsegpt.barn_sensors set quiet_since = now() - interval '16 minutes' where id = $1`, [s.id]);
  await as("authenticated", hand); await db.query(`select horsegpt.sensor_set($1, 'take')`, [s.id]);
  await watch();
  assert((await bell(hand, "sensor_crew")).length === 0, "taken, so no crew alert");
  await asOwner(); await db.query(`update horsegpt.barn_sensors set taken_by = null where id = $1`, [s.id]);
  await watch(); await watch();
  assert((await bell(hand, "sensor_crew")).length === 1, "crew once");
  assert((await bell(client, "sensor_crew")).length === 0, "a client is not crew");
  await report(s.key);
  assert((await bell(hand, "sensor_back")).length === 1, "everyone who was told hears it is back");
});

await check("low battery tells once until it is charged", async () => {
  const owner = await member();
  const s = await add(owner, null);
  for (const pct of [60, 20, 12, 30, 19]) await report(s.key, pct);
  assert((await bell(owner, "sensor_battery")).length === 1, "once");
  await report(s.key, 90); await report(s.key, 15);
  assert((await bell(owner, "sensor_battery")).length === 2, "again after charging");
});

await check("strangers, crew and wrong keys are kept out", async () => {
  const [owner, hand, other] = [await member(), await member(), await member()];
  const barn = await barnOf(owner);
  await join(barn, hand, "staff");
  const s = await add(owner, barn);
  await as("authenticated", other);
  assert((await rows(`select id from horsegpt.barn_sensors where id = $1`, [s.id])).length === 0, "a stranger sees nothing");
  await mustFail(`select horsegpt.sensor_set('${s.id}', 'remove')`);
  await mustFail(`select horsegpt.sensor_add('${barn}', 'Mine', 'Gate')`);
  await as("authenticated", hand);
  assert((await rows(`select id from horsegpt.barn_sensors where id = $1`, [s.id])).length === 1, "the crew sees it");
  await mustFail(`select key_hash from horsegpt.barn_sensors`);
  await mustFail(`select horsegpt.sensor_set('${s.id}', 'remove')`);
  await mustFail(`select horsegpt.sensor_report('${s.key}', null, '[]')`);
  await mustFail(`insert into horsegpt.barn_sensor_alerts (sensor_id, seq, title, happened_at) values ('${s.id}', 1, 'x', now())`);
  await as("authenticated", owner); await db.query(`select horsegpt.sensor_set($1, 'remove')`, [s.id]);
  await as("service_role", null);
  await mustFail(`select horsegpt.sensor_report('${s.key}', null, '[]')`);
  await mustFail(`select horsegpt.sensor_report(null, null, '[]')`);
});

await finish();
