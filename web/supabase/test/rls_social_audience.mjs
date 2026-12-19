// Corral S1-S7 (Phase 3 Track A): public by default, the member's own field picks, follower contact sharing only to
// the page owner, do-not-contact wins, export is logged, circle hides are private. Run AS the signed-in role.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_audience.mjs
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

await check("a new group starts Public and Open (admin defaults); hidden still hides", async () => {
  const O = await member();
  await as("authenticated", O);
  const made = await one(`select id from horsegpt.group_create('Sample Riders', 'club', null, null)`);
  const g = await one(`select audience, visibility, join_rule from horsegpt.groups where id = $1`, [made.id]);
  expect(g.audience === "public" && g.visibility === "members" && g.join_rule === "open", `got ${g.audience}/${g.visibility}/${g.join_rule}`);
  const hm = await one(`select id from horsegpt.group_create('Sample Quiet', 'club', null, 'invite', 'hidden')`);
  const h = await one(`select audience, visibility from horsegpt.groups where id = $1`, [hm.id]);
  expect(h.audience === "hidden" && h.visibility === "hidden", `hidden insert: ${h.audience}/${h.visibility}`);
});

await check("old code writing group visibility keeps Public when it says members", async () => {
  const O = await member();
  await as("authenticated", O);
  const g = await one(`select id from horsegpt.group_create('Sample Flip', 'club')`);
  await asOwner();
  await db.query(`update horsegpt.groups set visibility = 'hidden' where id = $1`, [g.id]);
  expect((await one(`select audience from horsegpt.groups where id = $1`, [g.id])).audience === "hidden", "hidden not kept");
  await db.query(`update horsegpt.groups set visibility = 'members' where id = $1`, [g.id]);
  expect((await one(`select audience from horsegpt.groups where id = $1`, [g.id])).audience === "public", "members did not widen to Public");
});

await check("a member who changed nothing: every field is Public, even to a signed-out visitor", async () => {
  const O = await member();
  await as("anon", null);
  expect((await one(`select horsegpt.member_field_visible($1, 'city') v`, [O])).v === true, "visitor can't see a Public field");
});

await check("the member's own pick wins: Followers and Only me narrow it; owner always sees", async () => {
  const O = await member(), F = await member(), X = await member();
  await as("authenticated", O);
  await db.query(`insert into horsegpt.social_field_settings (field_key, level) values ('city', 'followers'), ('phone_line', 'owner')`);
  expect((await one(`select horsegpt.member_field_visible($1, 'phone_line') v`, [O])).v === true, "owner can't see own field");
  await as("authenticated", F);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [O]);
  expect((await one(`select horsegpt.member_field_visible($1, 'city') v`, [O])).v === true, "follower can't see a Followers field");
  expect((await one(`select horsegpt.member_field_visible($1, 'phone_line') v`, [O])).v === false, "follower sees an Only me field");
  await as("authenticated", X);
  expect((await one(`select horsegpt.member_field_visible($1, 'city') v`, [O])).v === false, "stranger sees a Followers field");
  const n = await one(`select count(*)::int n from horsegpt.social_field_settings where user_id = $1`, [O]);
  expect(n.n === 0, "another member can read someone's field picks");
});

await check("follower contact goes only to the page owner, only for followers who share; do-not-contact wins", async () => {
  const O = await member(), A = await member(), B = await member(), C = await member();
  await as("authenticated", O);
  const p = await newPage();
  await as("authenticated", A); await follow(p.id);
  await as("authenticated", B); await follow(p.id);
  await db.query(`select horsegpt.follow_contact_set($1, false, false)`, [p.id]);
  await as("authenticated", C); await follow(p.id);
  await db.query(`select horsegpt.contact_optout_set(true)`);
  const share = await one(`select share_contact s from horsegpt.follows where follower = $1 and target_id = $2`, [C, p.id]);
  expect(share.s === false, "opting out of all did not stop sharing");
  await as("authenticated", O);
  const rows = (await db.query(`select user_id, phone, email from horsegpt.follower_contacts($1)`, [p.id])).rows;
  expect(rows.length === 1 && rows[0].user_id === A && rows[0].email, `owner got ${rows.length} rows`);
  await as("authenticated", A);
  const none = (await db.query(`select * from horsegpt.follower_contacts($1)`, [p.id])).rows;
  expect(none.length === 0, "a follower read the page's contact list");
});

await check("export is owner-only and writes an audit line with the row count", async () => {
  const O = await member(), A = await member();
  await as("authenticated", O);
  const p = await newPage();
  await as("authenticated", A); await follow(p.id);
  await mustFail(`select * from horsegpt.follower_export($1)`, [p.id], /HG_NOT_OWNER/);
  await as("authenticated", O);
  const rows = (await db.query(`select * from horsegpt.follower_export($1)`, [p.id])).rows;
  expect(rows.length === 1, `export gave ${rows.length}`);
  await asOwner();
  const a = await one(`select after from horsegpt.audit_log where action = 'social.follower_export' and target_id = $1`, [p.id]);
  expect(a && a.after.rows === 1, "no audit line for the export");
});

await check("texting needs its own opt-in: off by default, and stopping sharing stops texting", async () => {
  const O = await member(), A = await member();
  await as("authenticated", O);
  const p = await newPage();
  await as("authenticated", A); await follow(p.id);
  let f = await one(`select share_contact, text_opt_in from horsegpt.follows where follower = $1`, [A]);
  expect(f.share_contact === true && f.text_opt_in === false, `defaults ${f.share_contact}/${f.text_opt_in}`);
  await db.query(`select horsegpt.follow_contact_set($1, null, true)`, [p.id]);
  await db.query(`select horsegpt.follow_contact_set($1, false, null)`, [p.id]);
  f = await one(`select share_contact, text_opt_in from horsegpt.follows where follower = $1`, [A]);
  expect(f.share_contact === false && f.text_opt_in === false, `after stop ${f.share_contact}/${f.text_opt_in}`);
  const mine = (await db.query(`select page_id, share_contact from horsegpt.who_has_me_follows()`)).rows;
  expect(mine.length === 1 && mine[0].share_contact === false, "who has me does not list the follow");
});

await check("circle hides are the member's own: nobody else reads or writes them", async () => {
  const O = await member(), X = await member();
  await as("authenticated", O);
  await db.query(`insert into horsegpt.circle_hides (hidden_user_id) values ($1)`, [X]);
  await as("authenticated", X);
  expect((await one(`select count(*)::int n from horsegpt.circle_hides`)).n === 0, "hidden person sees the hide");
  await mustFail(`insert into horsegpt.circle_hides (user_id, hidden_user_id) values ($1, $2)`, [O, X], /row-level/);
});

await check("settings rows refuse values outside their range (admins change them on the panel, logged)", async () => {
  await asOwner();
  await mustFail(`update horsegpt.system_settings set value = '6000'::jsonb where key = 'social_post_max_chars'`, [], /5000|number from/);
  const v = await one(`select value from horsegpt.system_settings where key = 'social_post_max_chars'`);
  expect(Number(v.value) === 3000, "the bad value saved");
});

await check("export stops when Admin switches social_follower_export off; the list itself still shows", async () => {
  const O = await member(), A = await member();
  await as("authenticated", O);
  const p = await newPage();
  await as("authenticated", A); await follow(p.id);
  await asOwner();
  await db.query(`update horsegpt.feature_flags set enabled = false where key = 'social_follower_export'`);
  try {
    await as("authenticated", O);
    await mustFail(`select * from horsegpt.follower_export($1)`, [p.id], /HG_OFF/);
    const rows = (await db.query(`select * from horsegpt.follower_contacts($1)`, [p.id])).rows;
    expect(rows.length === 1, `list gave ${rows.length}`);
  } finally {
    await asOwner();
    await db.query(`update horsegpt.feature_flags set enabled = true where key = 'social_follower_export'`);
  }
});

await finish();
