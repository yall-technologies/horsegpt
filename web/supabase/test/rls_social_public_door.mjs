// Corral W22 (Phase 3 Track A), S11 / C24: the public door for signed-out visitors.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_public_door.mjs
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
const handleOf = async (id) => { await asOwner(); return (await one(`select public_handle from horsegpt.accounts where user_id = $1`, [id])).public_handle; };

await check("a member who changed nothing shows to visitors: public fields and everyone posts, nothing private", async () => {
  const A = await member();
  await as("authenticated", A);
  await db.query(`update horsegpt.accounts set city = 'Sample Town' where user_id = $1`, [A]);
  const pub = await one(`insert into horsegpt.posts (body) values ('Hello from the barn') returning id`);
  const fol = await one(`insert into horsegpt.posts (body, audience) values ('Followers only', 'followers') returning id`);
  const h = await handleOf(A);
  expect(h, "no handle");
  await as("anon", null);
  const p = await one(`select * from horsegpt.public_people_v where handle = $1`, [h]);
  expect(p && p.display_name && p.city === "Sample Town", `person ${JSON.stringify(p)}`);
  expect(!("phone" in p) && !("email" in p) && !("user_id" in p), "private columns in the view");
  const seen = (await db.query(`select id from horsegpt.public_posts_v where id = any($1)`, [[pub.id, fol.id]])).rows.map((x) => x.id);
  expect(seen.includes(pub.id) && !seen.includes(fol.id), `posts ${seen}`);
  await mustFail(`select 1 from horsegpt.posts limit 1`, [], /permission denied/);
  await mustFail(`select 1 from horsegpt.accounts limit 1`, [], /permission denied/);
});

await check("a field set to members only is blank for visitors", async () => {
  const A = await member();
  await as("authenticated", A);
  await db.query(`update horsegpt.accounts set city = 'Hidden Town' where user_id = $1`, [A]);
  await db.query(`insert into horsegpt.social_field_settings (user_id, field_key, level) values ($1, 'city', 'members')`, [A]);
  const h = await handleOf(A);
  await as("anon", null);
  const p = await one(`select city, residence_state from horsegpt.public_people_v where handle = $1`, [h]);
  expect(p && p.city === null && p.residence_state, `fields ${JSON.stringify(p)}`);
});

await check("minors never show to visitors, nor their posts", async () => {
  const M = await member({ is_18_plus: false, age_group: "13_17" });
  await as("authenticated", M);
  await db.query(`insert into horsegpt.posts (body) values ('Teen post')`).catch(() => null);
  const h = await handleOf(M);
  const kid = await one(`select is_18_plus, age_group from horsegpt.accounts where user_id = $1`, [M]);
  expect(h && (kid.is_18_plus === false || kid.age_group === "13_17"), `not a minor ${JSON.stringify(kid)} ${h}`);
  await as("anon", null);
  const n = (await one(`select count(*)::int n from horsegpt.public_people_v where handle = $1`, [h])).n;
  const posts = (await one(`select count(*)::int n from horsegpt.public_posts_v where author_handle = $1`, [h])).n;
  expect(n === 0 && posts === 0, `minor shown ${n} ${posts}`);
});

await check("the Admin switch closes the door; members are unaffected", async () => {
  const A = await member();
  await as("authenticated", A);
  const pub = await one(`insert into horsegpt.posts (body) values ('Door test') returning id`);
  await flag("social_public_door", false);
  try {
    await as("anon", null);
    const n = (await one(`select count(*)::int n from horsegpt.public_posts_v where id = $1`, [pub.id])).n;
    expect(n === 0, "door still open");
    await as("authenticated", A);
    const mine = (await one(`select count(*)::int n from horsegpt.posts where id = $1`, [pub.id])).n;
    expect(mine === 1, "member lost own post");
  } finally { await flag("social_public_door", true); }
});

await check("pages and groups show only at audience public", async () => {
  const A = await member();
  await as("authenticated", A);
  const pg1 = await one(`insert into horsegpt.profiles (kind, name, slug) values ('farm', 'Sample Farm', $1) returning id, audience`, ["f-" + randomUUID().slice(0, 8)]);
  await asOwner();
  const g = await one(`insert into horsegpt.groups (owner_id, slug, name) values ($2, $1, 'Sample Club') returning id, audience`, ["g-" + randomUUID().slice(0, 8), A]);
  await as("anon", null);
  const pages = (await one(`select count(*)::int n from horsegpt.public_pages_v where id = $1`, [pg1.id])).n;
  const groups = (await one(`select count(*)::int n from horsegpt.public_groups_v where id = $1`, [g.id])).n;
  expect(pages === (pg1.audience === "public" ? 1 : 0), `page ${pg1.audience} ${pages}`);
  expect(groups === (g.audience === "public" ? 1 : 0), `group ${g.audience} ${groups}`);
  expect(pg1.audience === "public" && g.audience === "public", `defaults ${pg1.audience} ${g.audience}`);
});

await finish();
