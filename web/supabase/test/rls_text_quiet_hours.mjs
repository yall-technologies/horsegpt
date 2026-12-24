// Texts to a page's followers stop in quiet hours (migration 20261224092000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_text_quiet_hours.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
const HOURS = 24;
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
const set = (key, value) => db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(value)]);
async function hourIn(tz) { return (await one(`select extract(hour from now() at time zone $1)::int h`, [tz])).h; }
// Quiet hours that do, or don't, cover this very moment in the default time zone, so the test passes at any time of day.
async function quiet(on) {
  const h = await hourIn("America/Denver");
  await set("sms_quiet_start_hour", (h + (on ? 0 : 2)) % HOURS);
  await set("sms_quiet_end_hour", (h + (on ? 1 : 3)) % HOURS);
}
const page = randomUUID();
const write = (channel, status) => db.query(`insert into horsegpt.crm_broadcasts (business_id, created_by, channel, body, status)
  values ($1, $1, $2, 'Clinic moved to Saturday', $3) returning id`, [page, channel, status]).then((r) => r.rows[0].id);
async function refused(work) {
  await db.query("savepoint s");
  const message = await work().then(() => null, (e) => e.message);
  await db.query("rollback to savepoint s");
  return message;
}

await check("in quiet hours a text can be written but not queued or sent; email and in-app still go", async () => {
  await quiet(true);
  const draft = await write("sms", "draft");
  for (const status of ["queued", "sent"]) {
    assert(/HG_QUIET_HOURS/.test(await refused(() => write("sms", status)) ?? ""), `a new text was ${status}`);
    const move = () => db.query(`update horsegpt.crm_broadcasts set status = $2 where id = $1`, [draft, status]);
    assert(/HG_QUIET_HOURS/.test(await refused(move) ?? ""), `a written text was ${status}`);
  }
  const mail = await write("email", "queued");
  assert(/HG_QUIET_HOURS/.test(await refused(() => db.query(`update horsegpt.crm_broadcasts set channel = 'sms' where id = $1`, [mail])) ?? ""), "an email became a text");
  await write("in_app", "sent");
  await db.query(`update horsegpt.crm_broadcasts set status = 'cancelled' where id = $1`, [draft]);
});

await check("outside quiet hours a text goes, up to the day's limit", async () => {
  await quiet(false);
  const draft = await write("sms", "draft");
  await db.query(`update horsegpt.crm_broadcasts set status = 'queued' where id = $1`, [draft]);
  await db.query(`insert into horsegpt.system_settings (key, value, value_kind, description) values ('crm_broadcast_daily_cap', '1', 'integer', 'Test')
    on conflict (key) do update set value = '1'`);
  assert(/HG_DAILY_LIMIT/.test(await refused(() => write("sms", "queued")) ?? ""), "past the limit");
});

await check("each person's own time zone is what counts, and a made-up one falls back", async () => {
  const h = await hourIn("America/New_York");
  await set("sms_quiet_start_hour", h);
  await set("sms_quiet_end_hour", (h + 1) % HOURS);
  const q = await one(`select horsegpt.sms_quiet_now('America/New_York') ny, horsegpt.sms_quiet_now('America/Los_Angeles') la,
    horsegpt.sms_quiet_now('Nowhere/Fake') fake, horsegpt.sms_quiet_now() standard`);
  assert(q.ny === true && q.la === false && q.fake === false && q.standard === false, JSON.stringify(q));
});

await db.end();
console.log(`text quiet hours: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
