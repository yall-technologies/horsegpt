// My Horses W11 (20261219146000_horsegpt_my_horses_telemetry.sql): telemetry is admin-only to read, members can only
// add to tracked measurements, the roll counts from real rows, and an alert is written once per period.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_telemetry.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, admin as newAdmin } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };
const adminUser = async () => { await asOwner(); return newAdmin(); };

await check("a member can add to a tracked measurement only, and can't read or run anything else", async () => {
  const x = await member();
  await as("authenticated", x);
  assert((await one(`select horsegpt.my_horses_track('repeat_sends') ok`)).ok === true, "tracked add refused");
  assert((await one(`select horsegpt.my_horses_track('saves_lost', '', 5) ok`)).ok === false, "a counted measurement took a member's number");
  assert((await one(`select horsegpt.my_horses_track('error_screens', 'Bad Dim!') ok`)).ok === false, "a bad dim was kept");
  assert((await db.query(`select * from horsegpt.telemetry_daily`)).rows.length === 0, "member read telemetry");
  assert((await db.query(`select * from horsegpt.my_horses_alert_rules`)).rows.length === 0, "member read alert rules");
  for (const sql of [`select horsegpt.my_horses_telemetry_roll()`, `select horsegpt.my_horses_alerts_run()`])
    await mustFail(sql, [], /Only the server/);
  await mustFail(`select * from horsegpt.my_horses_health()`, [], /Admins only/);
  await mustFail(`select horsegpt.my_horses_alert_rule_save('saves_lost', null, 1, 'day', true)`, [], /Admins only/);
  await as("anon", null);
  await mustFail(`select horsegpt.my_horses_track('repeat_sends')`, [], /permission denied/);
});

await check("a lost save is counted, raises one stop-ship alert a day, and shows on the admin card", async () => {
  const [a, boss] = [await member(), await adminUser()];
  await asOwner();
  await db.query(`insert into horsegpt.sync_ops (op_id, user_id, kind, received_at, kept_until) values (gen_random_uuid(), $1, 'horse_update', now() - interval '25 hours', now() + interval '1 day')`, [a]);
  await as("authenticated", boss);
  await db.query(`select horsegpt.my_horses_telemetry_roll()`);
  const first = (await one(`select horsegpt.my_horses_alerts_run() n`)).n;
  assert(first >= 1 && (await one(`select horsegpt.my_horses_alerts_run() n`)).n === 0, `alerts ${first} then repeat`);
  const alert = await one(`select message from horsegpt.admin_alerts where period_key like 'my_horses.saves_lost:%'`);
  assert(alert && alert.message.startsWith("Stop-ship. My Horses: Horse saves that never got lost is 1"), JSON.stringify(alert));
  const card = (await db.query(`select * from horsegpt.my_horses_health()`)).rows;
  const lost = card.find((r) => r.measure === "saves_lost");
  assert(card.length === 22 && lost.state === "alert" && lost.line.length === 14, JSON.stringify(lost));
  await db.query(`select horsegpt.my_horses_alert_rule_save('saves_lost', null, 3, 'day', true)`);
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.audit_log where actor = $1 and action = 'my_horses.alert_rule'`, [boss])).n === 1, "rule change not logged");
});

await finish();
