// Corral W12 (Phase 3 Track A): set once, not per post. Default post audience and share-on-follow are the member's own;
// field picks hide fields from member_profile; a circle hide keeps Followers-only posts from that person.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_prefs.mjs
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
const follow = (page) => db.query(`insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)`, [page]);

await check("the composer starts at the member's own pick, else the Admin default (Public = everyone)", async () => {
  const A = await member();
  await as("authenticated", A);
  let r = await one(`select horsegpt.my_post_audience() a`);
  expect(r.a === "everyone", `no pick gave ${r.a}`);
  await asOwner();
  await db.query(`update horsegpt.social_audience_defaults set default_audience = 'followers' where key = 'post'`);
  try {
    await as("authenticated", A);
    r = await one(`select horsegpt.my_post_audience() a`);
    expect(r.a === "followers", `admin followers gave ${r.a}`);
    await db.query(`insert into horsegpt.social_member_prefs (post_audience) values ('everyone')`);
    r = await one(`select horsegpt.my_post_audience() a`);
    expect(r.a === "everyone", `own pick gave ${r.a}`);
  } finally {
    await asOwner();
    await db.query(`update horsegpt.social_audience_defaults set default_audience = 'public' where key = 'post'`);
  }
});

await check("share-on-follow: the member's own pick sets new follows; do-not-contact still wins", async () => {
  const O = await member(), A = await member(), B = await member();
  await as("authenticated", O);
  const p = await newPage();
  await as("authenticated", A);
  await db.query(`insert into horsegpt.social_member_prefs (share_on_follow) values (false)`);
  await follow(p.id);
  let f = await one(`select share_contact s from horsegpt.follows where follower = $1`, [A]);
  expect(f.s === false, "own pick off still shared");
  await as("authenticated", B);
  await db.query(`insert into horsegpt.social_member_prefs (share_on_follow) values (true)`);
  await db.query(`select horsegpt.contact_optout_set(true)`);
  await follow(p.id);
  f = await one(`select share_contact s, text_opt_in t from horsegpt.follows where follower = $1`, [B]);
  expect(f.s === false && f.t === false, "do-not-contact did not win");
});

await check("prefs are the member's own: nobody else reads or writes them", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  await db.query(`insert into horsegpt.social_member_prefs (post_audience) values ('followers')`);
  await as("authenticated", B);
  const seen = (await db.query(`select * from horsegpt.social_member_prefs where user_id = $1`, [A])).rows;
  expect(seen.length === 0, "another member read the prefs");
  await mustFail(`insert into horsegpt.social_member_prefs (user_id, post_audience) values ($1, 'only_me')`, [A], /row-level security|violates/);
});

await check("field picks: Public by default; Followers and Only me hide a field from member_profile; owner sees all", async () => {
  const A = await member({ city: "Sampletown" }), B = await member(), C = await member();
  await as("authenticated", B);
  let r = await one(`select followers from horsegpt.member_profile($1)`, [A]);
  expect(r.followers === 0, "follower count hidden with no pick");
  await as("authenticated", A);
  await db.query(`insert into horsegpt.social_field_settings (field_key, level) values ('follower_list', 'followers'), ('residence_state', 'owner')`);
  await as("authenticated", C);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [A]);
  r = await one(`select followers, residence_state from horsegpt.member_profile($1)`, [A]);
  expect(r.followers === 1 && r.residence_state === null, `follower got ${r.followers}/${r.residence_state}`);
  await as("authenticated", B);
  r = await one(`select followers, residence_state from horsegpt.member_profile($1)`, [A]);
  expect(r.followers === null && r.residence_state === null, `stranger got ${r.followers}/${r.residence_state}`);
  await as("authenticated", A);
  r = await one(`select residence_state from horsegpt.member_profile($1)`, [A]);
  expect(r.residence_state === "UT", `owner got ${r.residence_state}`);
});

await check("an old field_privacy Only me row still hides the field", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  await db.query(`insert into horsegpt.field_privacy (field, audience) values ('residence_state', 'only_me')`);
  await as("authenticated", B);
  const r = await one(`select residence_state from horsegpt.member_profile($1)`, [A]);
  expect(r.residence_state === null, "old pick ignored");
});

await check("hide from my circle: the hidden person loses Followers-only posts, keeps Everyone posts", async () => {
  const A = await member(), B = await member();
  await as("authenticated", B);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [A]);
  await as("authenticated", A);
  const f = await one(`insert into horsegpt.posts (body, audience) values ('For followers', 'followers') returning id`);
  const e = await one(`insert into horsegpt.posts (body, audience) values ('For everyone', 'everyone') returning id`);
  await as("authenticated", B);
  let seen = (await db.query(`select id from horsegpt.posts where id = any($1)`, [[f.id, e.id]])).rows.length;
  expect(seen === 2, `before hide saw ${seen}`);
  await as("authenticated", A);
  await db.query(`insert into horsegpt.circle_hides (hidden_user_id) values ($1)`, [B]);
  const list = (await db.query(`select user_id from horsegpt.my_circle_hides()`)).rows;
  expect(list.length === 1 && list[0].user_id === B, "hidden list wrong");
  await as("authenticated", B);
  seen = (await db.query(`select id from horsegpt.posts where id = any($1)`, [[f.id, e.id]])).rows.map((x) => x.id);
  expect(seen.length === 1 && seen[0] === e.id, `after hide saw ${seen.length}`);
  await as("authenticated", A);
  const own = (await db.query(`select id from horsegpt.posts where id = $1`, [f.id])).rows.length;
  expect(own === 1, "author lost their own post");
});

await finish();
