// Corral W36 (Phase 3 Track A), S20: check-ins, Footsteps, Local, area alerts and their switches.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_map_alerts.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";

const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Sample", last_name: "Member", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, phone, raw_user_meta_data) values ($1, $2, $3, $4)`, [id, email, "+1555" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0"), meta]);
  return id;
}
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
const spot = async (lat, lng) => db.query(`insert into horsegpt.social_member_prefs (user_id, local_lat, local_lng) values (auth.uid(), $1, $2)
  on conflict (user_id) do update set local_lat = excluded.local_lat, local_lng = excluded.local_lng`, [lat, lng]);
const checkin = async (name, lat, lng, audience = "everyone") =>
  one(`insert into horsegpt.checkins (place_kind, place_name, lat, lng, audience) values ('spot', $1, $2, $3, $4) returning id`, [name, lat, lng, audience]);

await check("check-ins are Public by default; audience, blocks and the switch apply; Footsteps are mine only", async () => {
  const A = await member(), V = await member();
  await as("authenticated", A);
  const pub = await checkin("Arena one", 40.0, -105.0);
  const me = await checkin("Home barn", 40.0, -105.0, "only_me");
  expect((await one(`select audience from horsegpt.checkins where id = $1`, [pub.id])).audience === "everyone", "default not public");
  expect((await one(`select visits from horsegpt.footsteps where place_name = 'Arena one'`)).visits === 1, "footsteps missing");
  await as("authenticated", V);
  const seen = (await db.query(`select id from horsegpt.checkins where user_id = $1`, [A])).rows.map((r) => r.id);
  expect(seen.includes(pub.id) && !seen.includes(me.id), `seen ${seen}`);
  expect((await db.query(`select * from horsegpt.footsteps`)).rows.length === 0, "footsteps leak");
  await flag("social_checkins", false);
  try {
    await as("authenticated", V);
    expect((await db.query(`select id from horsegpt.checkins where user_id = $1`, [A])).rows.length === 0, "seen while off");
    await mustFail(`insert into horsegpt.checkins (place_kind, place_name) values ('spot', 'x')`, [], /row-level security/);
  } finally { await flag("social_checkins", true); }
});

await check("minors' check-ins show only to people connected to them", async () => {
  const born = new Date(); born.setFullYear(born.getFullYear() - 15);
  const K = await member({ is_18_plus: false, birth_date: born.toISOString().slice(0, 10), first_name: "Jamie", last_name: "Young" }), V = await member();
  await asOwner();
  const minor = (await one(`select horsegpt.is_minor_account($1) m`, [K])).m;
  await as("authenticated", K);
  const c = await checkin("Youth show", 41.0, -104.0);
  await as("authenticated", V);
  const n = (await one(`select count(*)::int n from horsegpt.checkins where id = $1`, [c.id])).n;
  expect(minor && n === 0, `minor=${minor} seen=${n}`);
});

await check("Local uses my spot and the Admin radius; alerts reach my area, honor the switch, and only admins write them", async () => {
  const A = await member(), B = await member();
  await as("authenticated", B);
  const near = await checkin("Near arena", 40.1, -105.1), far = await checkin("Far arena", 45.0, -90.0);
  await as("authenticated", A);
  await spot(40.0, -105.0);
  const loc = (await db.query(`select id from horsegpt.local_checkins(200)`)).rows.map((r) => r.id);
  expect(loc.includes(near.id) && !loc.includes(far.id), `local ${loc}`);
  await mustFail(`insert into horsegpt.area_alerts (kind, title, source, lat, lng, radius_miles, expires_at) values ('fire', 'Fire', 'Test', 40, -105, 30, now() + interval '1 day')`, [], /row-level security/);
  await asOwner();
  const al = await one(`insert into horsegpt.area_alerts (kind, level, title, source, lat, lng, radius_miles, expires_at) values ('fire', 'red', 'Grass fire', 'Test feed', 40.05, -105.05, 30, now() + interval '1 day') returning id`);
  await db.query(`insert into horsegpt.area_alerts (kind, title, source, lat, lng, radius_miles, expires_at) values ('road', 'Far road', 'Test feed', 45, -90, 10, now() + interval '1 day')`);
  await as("authenticated", A);
  let mine = (await db.query(`select * from horsegpt.my_area_alerts()`)).rows;
  expect(mine.length >= 1 && mine[0].id === al.id && !mine[0].read && !mine.some((m) => m.title === "Far road"), `alerts ${JSON.stringify(mine)}`);
  await db.query(`insert into horsegpt.alert_reads (alert_id) values ($1)`, [al.id]);
  mine = (await db.query(`select * from horsegpt.my_area_alerts()`)).rows;
  expect(mine.find((m) => m.id === al.id).read, "read mark missing");
  await flag("social_alerts", false);
  try { await as("authenticated", A); expect((await db.query(`select * from horsegpt.my_area_alerts()`)).rows.length === 0, "alerts while off"); }
  finally { await flag("social_alerts", true); }
});

await finish();
