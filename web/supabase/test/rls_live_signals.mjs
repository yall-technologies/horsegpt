// Speed, traffic, errors and load: counted right, only for admins to read, and never saying who.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, rows } from "./harness/wave4-helpers.mjs";

const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const send = async (who, list) => { await as("authenticated", who); return (await one(`select horsegpt.signals_note($1) n`, [JSON.stringify(list)])).n; };
const ok = (up_to_ms, hits, area = "page:horses") => ({ area, outcome: "ok", up_to_ms, hits });
const board = async (boss) => { await as("authenticated", boss); return (await one(`select horsegpt.admin_signals() s`)).s; };

await check("speed, traffic and errors add up over members", async () => {
  const [boss, a, b] = [await admin(), await member(), await member()];
  await send(a, [ok(100, 90), ok(500, 5)]);
  await send(b, [ok(2000, 5), { ...ok(4000, 4, "api:chat"), outcome: "failed" }]);
  const s = await board(boss);
  assert(s.answers === 104 && s.failed === 4 && s.busiest_minute === 104, JSON.stringify(s));
  assert(s.ok_half_ms === 100 && s.ok_most_ms === 500 && s.failed_most_ms === 4000, "good and failed speed apart");
  assert(s.areas.length === 2 && s.areas[0].area === "page:horses" && s.connections > 0 && s.connections_max >= s.connections, "parts and load");
  assert(s.limits.signal_speed_ms === 500, "limit from the alert rules");
});

await check("the server's own crashes count, and only the server can add them", async () => {
  const [boss, a] = [await admin(), await member()];
  await as("authenticated", a);
  await mustFail(`select horsegpt.svc_signal_crash('page:horses')`);
  await as("service_role", null);
  for (let i = 0; i < 2; i++) await db.query(`select horsegpt.svc_signal_crash('page:horses')`);
  await db.query(`select horsegpt.svc_signal_crash('page:Not An Area')`);
  assert((await board(boss)).crashes === 2, "two crashes");
});

await check("ids, unknown steps, crashes from a member and huge counts are dropped or cut", async () => {
  const a = await member();
  const n = await send(a, [ok(100, 5000), ok(150, 1), ok(100, 1, "page:Someone Else"), ok(100, 0), { ...ok(100, 1), outcome: "crash" }]);
  await asOwner();
  const r = await rows(`select * from horsegpt.signal_minutes`);
  assert(n === 1 && r.length === 1 && r[0].hits === 1000 && !JSON.stringify(r).includes(a), JSON.stringify(r));
  await as("authenticated", a);
  await mustFail(`select horsegpt.signals_note('{"a":1}')`);
});

await check("one member can't flood the counts: the hourly limit is the Admin setting", async () => {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '2' where key = 'signals_sends_per_hour'`);
  const a = await member();
  await send(a, [ok(100, 1)]); await send(a, [ok(100, 1)]);
  assert((await send(a, [ok(100, 1)])) === 0, "third is not counted");
});

await check("members and visitors can't read the board or the counts", async () => {
  const a = await member();
  await as("authenticated", a);
  for (const q of [`select horsegpt.admin_signals()`, `select * from horsegpt.signal_minutes`, `select horsegpt.signal_speed(now(), 'ok', null, 0.5)`]) await mustFail(q);
  await as("anon", null);
  await mustFail(`select horsegpt.signals_note('[]')`);
});

await finish();
