// Step E0 (where a horse lives): row-level security tests, run AS the signed-in role ("authenticated" with a JWT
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

await check("a stranger member still sees the horse but can no longer read where it lives", async () => {
  const w = await world();
  await as("authenticated", w.X);
  expect((await n(`select count(*) n from horsegpt.animals where id = $1`, [w.h])) === 1, "horse not visible");
  expect((await one(`select name from horsegpt.animals where id = $1`, [w.h])).name === "SAMPLE QUIET RIVER", "name");
  await mustFail(`select lives_at_text from horsegpt.animals where id = $1`, [w.h], /permission denied/);
  await mustFail(`select lives_at_profile_id from horsegpt.animals where id = $1`, [w.h], /permission denied/);
  await mustFail(`select * from horsegpt.animals where id = $1`, [w.h], /permission denied/);
  expect((await placeOf(w.h)).n === 0, "stranger got the place from horse_place");
  await mustFail(`select * from horsegpt_lockbox.horse_places`, [], /permission denied/);
});

await check("the owner's place save lands in the lockbox and the owner reads it back", async () => {
  const w = await world();
  await asOwner();
  const row = await one(`select place_page_id, place_text, set_by from horsegpt_lockbox.horse_places where animal_id = $1`, [w.h]);
  expect(row && row.place_page_id === w.barn && row.place_text === "North pasture" && row.set_by === w.O, JSON.stringify(row));
  await as("authenticated", w.O);
  const p = await placeOf(w.h);
  expect(p.n === 1 && p.txt === "North pasture", JSON.stringify(p));
  const mine = await one(`select lives_at_text, lives_at_profile_id from horsegpt.my_horses() where id = $1`, [w.h]);
  expect(mine.lives_at_text === "North pasture" && mine.lives_at_profile_id === w.barn, JSON.stringify(mine));
  await db.query(`update horsegpt.animals set breed = 'Quarter Horse' where id = $1`, [w.h]);
  await db.query(`update horsegpt.animals set lives_at_profile_id = null, lives_at_text = null where id = $1`, [w.h]);
  await asOwner();
  expect((await n(`select count(*) n from horsegpt_lockbox.horse_places where animal_id = $1`, [w.h])) === 0, "clear kept the row");
});

await check("a tied helper (active trainer tie) sees the place; a pending tie does not", async () => {
  const w = await world();
  const T = await member(), P = await member();
  await as("authenticated", w.O);
  const t = (await one(`select horsegpt.tie_add($1, 'trainer', $2) id`, [w.h, T])).id;
  await db.query(`select horsegpt.tie_add($1, 'trainer', $2)`, [w.h, P]);
  await as("authenticated", T);
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  expect((await placeOf(w.h)).n === 1, "tied trainer cannot see place");
  await as("authenticated", P);
  expect((await placeOf(w.h)).n === 0, "pending tie sees place");
});

await check("the barn team (barn owner and an accepted staff member) sees the place", async () => {
  const B = await member(), S = await member();
  const barn = await farm(B);
  const w = await world();
  await asOwner();
  await db.query(`update horsegpt.animals set farm_id = $2 where id = $1`, [w.h, barn]);
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at, all_horses) values ($1, $2, 'staff', now(), true)`, [barn, S]);
  await as("authenticated", B);
  expect((await placeOf(w.h)).n === 1, "barn owner cannot see place");
  await as("authenticated", S);
  expect((await placeOf(w.h)).n === 1, "barn staff cannot see place");
});

await check("a linked parent of a teen owner sees the place; an unlinked adult does not", async () => {
  const P = await member(), teen = await member({ is_18_plus: false, age_group: "13_17" });
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
                  select gp.link_id, gt.link_id, now() from horsegpt_lockbox.links gp, horsegpt_lockbox.links gt
                  where gp.user_id = $1 and gt.user_id = $2`, [P, teen]);
  await as("authenticated", teen);
  const h = (await one(`insert into horsegpt.animals (name, visibility) values ('SAMPLE SMALL STAR', 'members') returning id`)).id;
  await db.query(`update horsegpt.animals set lives_at_text = 'Back lot' where id = $1`, [h]);
  await as("authenticated", P);
  expect((await placeOf(h)).n === 1, "linked parent cannot see place");
  const X = await member();
  await as("authenticated", X);
  expect((await placeOf(h)).n === 0, "unlinked adult sees place");
});

await check("the owner of the place page sees the place and the horse in profile_horses; a stranger does not", async () => {
  const w = await world();
  const H = await member();
  const host = await farm(H);
  await as("authenticated", w.O);
  await db.query(`update horsegpt.animals set lives_at_profile_id = $2 where id = $1`, [w.h, host]);
  await as("authenticated", H);
  expect((await placeOf(w.h)).n === 1, "host page owner cannot see place");
  expect((await n(`select count(*) n from horsegpt.profile_horses($1) where animal_id = $2`, [host, w.h])) === 1, "host list");
  await as("authenticated", w.X);
  expect((await n(`select count(*) n from horsegpt.profile_horses($1) where animal_id = $2`, [host, w.h])) === 0, "stranger list");
});

await check("a lives-at tie is hidden from strangers but seen by the owner and the place page owner", async () => {
  const w = await world();
  const H = await member(), R = await member();
  const host = await farm(H);
  await as("authenticated", w.O);
  const t = (await one(`select horsegpt.tie_add($1, 'lives_at', null, $2) id`, [w.h, host])).id;
  const r = (await one(`select horsegpt.tie_add($1, 'rider', $2) id`, [w.h, R])).id;
  await asOwner();
  await db.query(`update horsegpt.animal_ties set status = 'active', visibility = 'members' where id in ($1, $2)`, [t, r]);
  await as("authenticated", w.O);
  expect((await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [t])) === 1, "owner lost the tie");
  await as("authenticated", H);
  expect((await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [t])) === 1, "page owner lost the tie");
  await as("authenticated", w.X);
  expect((await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [t])) === 0, "stranger sees the lives-at tie");
  expect((await n(`select count(*) n from horsegpt.animal_ties where id = $1`, [r])) === 1, "other ties should stay visible");
});

await check("place history is hidden from strangers; other history stays visible", async () => {
  const w = await world();
  await as("authenticated", w.O);
  await db.query(`update horsegpt.animals set color = 'Bay' where id = $1`, [w.h]);
  expect((await n(`select count(*) n from horsegpt.horse_revisions where animal_id = $1 and field like 'lives_at%'`, [w.h])) === 2, "owner history");
  await as("authenticated", w.X);
  expect((await n(`select count(*) n from horsegpt.horse_revisions where animal_id = $1 and field like 'lives_at%'`, [w.h])) === 0, "stranger sees place history");
  expect((await n(`select count(*) n from horsegpt.horse_revisions where animal_id = $1 and field = 'color'`, [w.h])) === 1, "other history hidden");
});

await check("visitors (anon) cannot call the place functions or read the lockbox", async () => {
  const w = await world();
  await as("anon", null);
  await mustFail(`select * from horsegpt.horse_place($1)`, [w.h], /permission denied/);
  await mustFail(`select horsegpt.horse_place_allowed($1)`, [w.h], /permission denied/);
  await mustFail(`select * from horsegpt.horses_placed_at($1)`, [w.barn], /permission denied/);
  await mustFail(`select * from horsegpt_lockbox.horse_places`, [], /permission denied/);
});

await check("members can still add a horse and edit their own horse (insert returning id, update other fields)", async () => {
  const O = await member();
  await as("authenticated", O);
  const h = (await one(`insert into horsegpt.animals (name, lives_at_text) values ('SAMPLE BRIGHT HILL', 'Arena barn') returning id`)).id;
  await db.query(`update horsegpt.animals set barn_name = 'Hill' where id = $1`, [h]);
  expect((await one(`select barn_name from horsegpt.animals where id = $1`, [h])).barn_name === "Hill", "edit");
  expect((await placeOf(h)).txt === "Arena barn", "insert place not in lockbox");
});

await asOwner();
await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
