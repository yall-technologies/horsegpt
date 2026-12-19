// Step E0 (who sees where a horse lives; public by default): row-level security tests, run AS the signed-in role ("authenticated" with a JWT
// subject), as anon, and as the database owner for setup. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horse_places.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function n(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function farm(owner) {
  await as("authenticated", owner);
  return (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample Barn') returning id`,
    ["sample-" + randomUUID().slice(0, 8)])).id;
}
// A members-only horse owned by O that lives at O's sample barn page, plus the words "North pasture".
async function world() {
  const O = await member(), X = await member();
  const barn = await farm(O);
  await as("authenticated", O);
  const h = (await one(`insert into horsegpt.animals (name, visibility) values ('SAMPLE QUIET RIVER', 'members') returning id`)).id;
  await db.query(`update horsegpt.animals set lives_at_profile_id = $2, lives_at_text = 'North pasture' where id = $1`, [h, barn]);
  return { O, X, barn, h };
}
const placeOf = (h) => one(`select count(*)::int n, max(place_text) txt from horsegpt.horse_place($1)`, [h]);
async function setAud(owner, h, aud) {
  await as("authenticated", owner);
  await db.query(`select horsegpt.horse_set_field_audience($1, 'place', $2)`, [h, aud]);
}

await check("default Public: a member sees the place through horse_place, but never by reading the table", async () => {
  const w = await world();
  await as("authenticated", w.X);
  expect((await one(`select name from horsegpt.animals where id = $1`, [w.h])).name === "SAMPLE QUIET RIVER", "name");
  const p = await placeOf(w.h);
  expect(p.n === 1 && p.txt === "North pasture", "member should see a Public place: " + JSON.stringify(p));
  await mustFail(`select lives_at_text from horsegpt.animals where id = $1`, [w.h], /permission denied/);
  await mustFail(`select * from horsegpt.animals where id = $1`, [w.h], /permission denied/);
  await mustFail(`select * from horsegpt.horse_field_settings`, [], /permission denied/);
});

await check("Public by default: a NEW horse with a place and a NEW member page are readable by another member", async () => {
  const O = await member(), X = await member();
  await as("authenticated", O);
  const h = (await one(`insert into horsegpt.animals (name, lives_at_text) values ('SAMPLE NEW DAWN', 'South barn') returning id, visibility`));
  const pg = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('person', $1, 'Sample Person') returning id, visibility`, ["sample-" + randomUUID().slice(0, 8)]));
  expect(h.visibility === "members" && pg.visibility === "members", `starting visibility ${h.visibility}/${pg.visibility}`);
  await as("authenticated", X);
  expect((await n(`select count(*) n from horsegpt.animals where id = $1`, [h.id])) === 1, "new horse not readable");
  expect((await placeOf(h.id)).txt === "South barn", "new horse place not readable");
  expect((await n(`select count(*) n from horsegpt.profiles where id = $1`, [pg.id])) === 1, "new page not readable");
  // Every default starts Public; the one written exception is chip, brand, tattoo, passport and UELN numbers (lockbox
  // ids start at Team, Kinnon's rule; My Horses W9 adds that row).
  const d = await one(`select string_agg(key || '=' || default_audience, ',' order by key) s from horsegpt.visibility_defaults where key <> 'ids'`);
  expect(!/=(members|team|owner)/.test(d.s) && /new_horse=public/.test(d.s) && /place=public/.test(d.s), "defaults are not all Public: " + d.s);
  const ids = await one(`select coalesce(max(default_audience), 'team') a from horsegpt.visibility_defaults where key = 'ids'`);
  expect(ids.a === "team", "lockbox ids should start at Team: " + ids.a);
});

await check("the starting visibility of new horses and pages comes from the admin default (logged)", async () => {
  const AD = await member(), O = await member(), X = await member();
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [AD]);
  await as("authenticated", AD);
  await db.query(`select horsegpt.admin_set_visibility_default('new_horse', 'team', 'Trying a team default')`);
  await db.query(`select horsegpt.admin_set_visibility_default('new_page', 'owner', 'Trying an only-me default')`);
  await as("authenticated", O);
  const h = await one(`insert into horsegpt.animals (name) values ('SAMPLE LATE STAR') returning id, visibility`);
  const pg = await one(`insert into horsegpt.profiles (kind, slug, name) values ('person', $1, 'Sample Person') returning id, visibility`, ["sample-" + randomUUID().slice(0, 8)]);
  expect(h.visibility === "team" && pg.visibility === "private", `got ${h.visibility}/${pg.visibility}`);
  await as("authenticated", X);
  expect((await n(`select count(*) n from horsegpt.animals where id = $1`, [h.id])) === 0, "team horse visible to stranger");
  await asOwner();
  expect((await n(`select count(*) n from horsegpt.audit_log where action = 'visibility.default' and actor = $1`, [AD])) === 2, "not logged");
});

await check("owner sets Team: a stranger member loses the place, the tie and the place history", async () => {
  const w = await world();
  const H = await member();
  const host = await farm(H);
  await as("authenticated", w.O);
  const t = (await one(`select horsegpt.tie_add($1, 'standing_location', null, $2) id`, [w.h, host])).id;
  await asOwner();
  await db.query(`update horsegpt.animal_ties set status = 'active', visibility = 'members' where id = $1`, [t]);
  await as("authenticated", w.X);
  expect((await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [t])) === 1, "Public: stands-at tie should show");
  await setAud(w.O, w.h, "team");
  await as("authenticated", w.X);
  expect((await placeOf(w.h)).n === 0, "stranger still gets the place");
  expect((await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [t])) === 0, "stranger sees the stands-at tie");
  expect((await n(`select count(*) n from horsegpt.horse_revisions where animal_id = $1 and field like 'lives_at%'`, [w.h])) === 0, "stranger sees place history");
  expect((await n(`select count(*) n from horsegpt.profile_horses($1) where animal_id = $2`, [w.barn, w.h])) === 0, "stranger sees it in profile_horses");
  await as("authenticated", w.O);
  expect((await placeOf(w.h)).txt === "North pasture", "owner lost the place");
  expect((await one(`select lives_at_text from horsegpt.my_horses() where id = $1`, [w.h])).lives_at_text === "North pasture", "my_horses");
  await as("authenticated", H);
  expect((await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [t])) === 1, "page owner lost the tie");
});

await check("Team: an active tied trainer, the barn team, the place page owner and a linked parent see it; a pending tie does not", async () => {
  const w = await world();
  const T = await member(), P = await member(), B = await member(), S = await member(), H = await member();
  const barn = await farm(B), host = await farm(H);
  await as("authenticated", w.O);
  const t = (await one(`select horsegpt.tie_add($1, 'trainer', $2) id`, [w.h, T])).id;
  await db.query(`select horsegpt.tie_add($1, 'trainer', $2)`, [w.h, P]);
  await db.query(`update horsegpt.animals set lives_at_profile_id = $2 where id = $1`, [w.h, host]);
  await asOwner();
  await db.query(`update horsegpt.animals set farm_id = $2 where id = $1`, [w.h, barn]);
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at, all_horses) values ($1, $2, 'staff', now(), true)`, [barn, S]);
  await as("authenticated", T);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  await setAud(w.O, w.h, "team");
  for (const [who, label] of [[T, "tied trainer"], [B, "barn owner"], [S, "barn staff"], [H, "place page owner"]]) {
    await as("authenticated", who);
    expect((await placeOf(w.h)).n === 1, `${label} cannot see place`);
  }
  await as("authenticated", P);
  expect((await placeOf(w.h)).n === 0, "pending tie sees place");
  await as("authenticated", H);
  expect((await n(`select count(*) n from horsegpt.profile_horses($1) where animal_id = $2`, [host, w.h])) === 1, "host list");
});

await check("Only me: tied trainer loses it; a teen owner's linked parent keeps it; an unlinked adult never sees it", async () => {
  const P = await member(), teen = await member({ is_18_plus: false, age_group: "13_17" }), T = await member(), X = await member();
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
                  select gp.link_id, gt.link_id, now() from horsegpt_lockbox.links gp, horsegpt_lockbox.links gt
                  where gp.user_id = $1 and gt.user_id = $2`, [P, teen]);
  await as("authenticated", teen);
  const h = (await one(`insert into horsegpt.animals (name, visibility) values ('SAMPLE SMALL STAR', 'members') returning id`)).id;
  await db.query(`update horsegpt.animals set lives_at_text = 'Back lot' where id = $1`, [h]);
  const t = (await one(`select horsegpt.tie_add($1, 'trainer', $2) id`, [h, T])).id;
  await as("authenticated", T);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  await setAud(teen, h, "owner");
  await as("authenticated", T);
  expect((await placeOf(h)).n === 0, "trainer sees an Only me place");
  await as("authenticated", P);
  expect((await placeOf(h)).n === 1, "linked parent cannot see place");
  await as("authenticated", X);
  expect((await placeOf(h)).n === 0, "unlinked adult sees place");
});

await check("only the owner can change the setting; the owner sees it, back to default with none", async () => {
  const w = await world();
  const T = await member();
  await as("authenticated", w.O);
  const t = (await one(`select horsegpt.tie_add($1, 'trainer', $2, null, 'edit') id`, [w.h, T])).id;
  await as("authenticated", T);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  await mustFail(`select horsegpt.horse_set_field_audience($1, 'place', 'members')`, [w.h], /only the horse's owner/);
  await as("authenticated", w.X);
  await mustFail(`select horsegpt.horse_set_field_audience($1, 'place', 'public')`, [w.h], /only the horse's owner/);
  expect((await n(`select count(*) n from horsegpt.horse_field_audiences($1)`, [w.h])) === 0, "stranger reads the owner's settings");
  await setAud(w.O, w.h, "team");
  let r = await one(`select audience, is_default from horsegpt.horse_field_audiences($1) where group_key = 'place'`, [w.h]);
  expect(r.audience === "team" && r.is_default === false, JSON.stringify(r));
  await mustFail(`select horsegpt.horse_set_field_audience($1, 'place', 'everyone')`, [w.h], /check constraint/);
  await db.query(`select horsegpt.horse_set_field_audience($1, 'place', null)`, [w.h]);
  r = await one(`select audience, is_default from horsegpt.horse_field_audiences($1) where group_key = 'place'`, [w.h]);
  expect(r.audience === "public" && r.is_default === true, JSON.stringify(r));
});

await check("admin changes the default (logged with the reason); horses without a pick follow it; members can't change it", async () => {
  const w = await world();
  const AD = await member();
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [AD]);
  await as("authenticated", w.X);
  await mustFail(`select horsegpt.admin_set_visibility_default('place', 'team', 'trying it')`, [], /Only an admin/);
  await mustFail(`update horsegpt.visibility_defaults set default_audience = 'team'`, [], /permission denied/);
  await as("authenticated", AD);
  await mustFail(`select horsegpt.admin_set_visibility_default('place', 'team', 'no')`, [], /HG_REASON/);
  await db.query(`select horsegpt.admin_set_visibility_default('place', 'team', 'Safer default for now')`);
  await as("authenticated", w.X);
  expect((await placeOf(w.h)).n === 0, "horse without a pick ignores the new default");
  await asOwner();
  const log = await one(`select actor, before, after, reason from horsegpt.audit_log where action = 'visibility.default' order by id desc limit 1`);
  expect(log && log.actor === AD && log.before.audience === "public" && log.after.audience === "team" && log.reason === "Safer default for now", JSON.stringify(log));
});

await check("visitors (signed out) see a Public horse's place and nothing of the owner's settings (Kinnon: public by default)", async () => {
  const w = await world();
  await as("anon", null);
  expect((await placeOf(w.h)).txt === "North pasture", "visitor can't see a Public horse's place");
  for (const sql of [`select horsegpt.horse_field_allowed($1, 'place')`, `select * from horsegpt.horse_field_audiences($1)`])
    await mustFail(sql, [w.h], /permission denied/);
  await mustFail(`select * from horsegpt.horses_placed_at($1)`, [w.barn], /permission denied/);
  await mustFail(`select * from horsegpt.visibility_defaults`, [], /permission denied/);
});

await check("members can still add a horse and edit their own horse; clearing the place clears it", async () => {
  const O = await member();
  await as("authenticated", O);
  const h = (await one(`insert into horsegpt.animals (name, lives_at_text) values ('SAMPLE BRIGHT HILL', 'Arena barn') returning id`)).id;
  await db.query(`update horsegpt.animals set barn_name = 'Hill' where id = $1`, [h]);
  expect((await one(`select barn_name from horsegpt.animals where id = $1`, [h])).barn_name === "Hill", "edit");
  expect((await placeOf(h)).txt === "Arena barn", "new place not readable by owner");
  await db.query(`update horsegpt.animals set lives_at_text = null where id = $1`, [h]);
  expect((await placeOf(h)).n === 0, "cleared place still shows");
});

await asOwner();
await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
