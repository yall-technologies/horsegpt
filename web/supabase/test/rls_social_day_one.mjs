// Corral W18 (Phase 3 Track A), SO-05 / SO-06: day-one follows (official pages, team and barn mates, the inviter's
// follows and pages; counts and switch from Admin) and program circles. Usage: DATABASE_URL=... node supabase/test/rls_social_day_one.mjs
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
const slug = () => "sample-" + randomUUID().slice(0, 8);
const newPage = () => one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample Farm') returning id`, [slug()]);
const page = () => one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample Farm') returning id`, [slug()]).then((r) => r.id);
const setting = async (key, v) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, String(v)]); };
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
async function invitedBy(inviter) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash, created_by) values (horsegpt.email_hash($1), $2) returning code`, [email, inviter])).code;
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Sample", last_name: "Newcomer", residence_state: "UT", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, phone, raw_user_meta_data) values ($1, $2, $3, $4)`, [id, email, "+1555" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0"), meta]);
  return id;
}
const finishSetup = async (u) => { await asOwner(); await db.query(`update horsegpt.accounts set setup_done_at = now() where user_id = $1`, [u]); };
const dayOne = (u) => db.query(`select target_kind k, target_id t from horsegpt.follows where follower = $1 and source = 'day_one'`, [u]).then((r) => r.rows);

async function inviterWithFollows() {
  const I = await member(), X = await member(), PO = await member();
  await as("authenticated", PO); const P = await page();
  await as("authenticated", I);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1), ('profile', $2)`, [X, P]);
  await asOwner(); const O = await one(`insert into horsegpt.profiles (kind, slug, name, owner_id) values ('organization', $1, 'Official Sample', $2) returning id`, [slug(), PO]);
  await db.query(`insert into horsegpt.social_official_pages (profile_id) values ($1) on conflict do nothing`, [O.id]);
  return { I, X, P, O: O.id };
}

await check("finishing setup follows the official page, the inviter's people and pages (source day_one)", async () => {
  const { I, X, P, O } = await inviterWithFollows();
  const N = await invitedBy(I);
  await finishSetup(N);
  const rows = await dayOne(N);
  const has = (k, t) => rows.some((r) => r.k === k && r.t === t);
  expect(has("profile", O) && has("member", X) && has("profile", P), JSON.stringify(rows));
});

await check("the Admin counts limit day-one follows; 0 people means no member follows", async () => {
  const { I } = await inviterWithFollows();
  const N = await invitedBy(I);
  await setting("social_day_one_people", 0);
  try {
    await finishSetup(N);
    const rows = await dayOne(N);
    expect(!rows.some((r) => r.k === "member"), "people followed with a 0 count");
    expect(rows.some((r) => r.k === "profile"), "pages missing");
  } finally { await setting("social_day_one_people", 200); }
});

await check("switch off: a new member starts with no day-one follows", async () => {
  const { I } = await inviterWithFollows();
  const N = await invitedBy(I);
  await flag("social_day_one_follows", false);
  try {
    await finishSetup(N);
    expect((await dayOne(N)).length === 0, "follows made with the switch off");
  } finally { await flag("social_day_one_follows", true); }
});

await check("only an admin changes the official pages; members can't run day-one for someone else", async () => {
  const A = await member(), Adm = await member();
  await as("authenticated", A); const p = await page();
  await mustFail(`select horsegpt.admin_set_official_page($1, true)`, [p], /Not allowed/);
  await mustFail(`select horsegpt.day_one_follows_for($1)`, [Adm], /permission denied/);
  await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [Adm]);
  await as("authenticated", Adm);
  await db.query(`select horsegpt.admin_set_official_page($1, true, 'test')`, [p]);
  await asOwner();
  const a = await one(`select count(*)::int n from horsegpt.audit_log where action = 'social.official_page' and target_id = $1`, [p]);
  expect(a.n === 1, "no audit line");
});

await check("enrolling a horse in a program joins its owner to the program circle; members see each other, others don't", async () => {
  const A = await member(), B = await member(), C = await member();
  await asOwner();
  const prog = await one(`insert into horsegpt.programs (name) values ('Sample Incentive') returning id`);
  for (const u of [A, B]) {
    await as("authenticated", u);
    const h = await one(`insert into horsegpt.animals (name) values ('Sample Horse') returning id`);
    await db.query(`insert into horsegpt.program_enrollments (animal_id, program_id) values ($1, $2)`, [h.id, prog.id]);
  }
  await as("authenticated", A);
  const mine = (await db.query(`select circle_id, why, members from horsegpt.my_circles()`)).rows;
  expect(mine.length === 1 && mine[0].members === 2 && /Sample Horse/.test(mine[0].why), JSON.stringify(mine));
  const people = (await db.query(`select user_id from horsegpt.circle_people('program', $1)`, [prog.id])).rows;
  expect(people.length === 1 && people[0].user_id === B, "circle mates wrong");
  await as("authenticated", C);
  const none = (await db.query(`select user_id from horsegpt.circle_people('program', $1)`, [prog.id])).rows;
  expect(none.length === 0, "an outsider listed the circle");
});

await finish();
