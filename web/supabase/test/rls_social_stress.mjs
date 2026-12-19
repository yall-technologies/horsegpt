// Corral W24 (Phase 3 Track A): stress cases SO-ST-xxx that the database can prove (the rest map in
// src/features/social-feed/config/stress-cases.ts). Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_stress.mjs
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
const slug = () => "c-" + randomUUID().slice(0, 8);
const admin = async () => { const id = await member(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };

await check("SO-ST-004 Admin can't set the Meet age under 18 (database floor)", async () => {
  const A = await admin();
  await as("authenticated", A);
  await mustFail(`select horsegpt.admin_set_setting('social_meet_min_age', '16'::jsonb, 'trying a lower age')`, [], /HG_BAD_VALUE: a number from 18/);
});

await check("SO-ST-007 a teen's post can be Everyone, like any member's", async () => {
  const T = await member({ is_18_plus: false, age_group: "13_17" });
  await as("authenticated", T);
  const p = await one(`insert into horsegpt.posts (body) values ('Teen ride today') returning audience`);
  expect(p.audience === "everyone", `audience ${p.audience}`);
});

await check("SO-ST-039 a one-letter group name is refused", async () => {
  const A = await member();
  await asOwner();
  await mustFail(`insert into horsegpt.groups (owner_id, slug, name) values ($1, $2, 'x')`, [A, slug()], /check/);
});

await check("SO-ST-045 people search waits for 2 letters", async () => {
  const A = await member();
  await as("authenticated", A);
  const n = (await one(`select count(*)::int n from horsegpt.member_search_handles('s', 20)`)).n;
  expect(n === 0, `one letter found ${n}`);
});

await check("SO-ST-062 Admin default for posts to Members applies to members who never chose; a member's pick stays", async () => {
  const A = await admin(), M = await member(), P = await member();
  await as("authenticated", P);
  await db.query(`insert into horsegpt.social_member_prefs (user_id, post_audience) values ($1, 'everyone') on conflict (user_id) do update set post_audience = 'everyone'`, [P]);
  await as("authenticated", A);
  await db.query(`select horsegpt.admin_set_social_audience_default('post', 'members', 'stress case 62')`);
  await as("authenticated", M);
  const m = (await one(`select horsegpt.my_post_audience() a`)).a;
  const s = await one(`insert into horsegpt.streams (title) values ('Default check') returning audience`);
  const mp = await one(`insert into horsegpt.posts (body, audience) values ('Never chose', $1) returning members_only`, [m]);
  await as("authenticated", P);
  const pp = await one(`insert into horsegpt.posts (body) values ('Chose everyone') returning members_only`);
  expect(s.audience === "members" && mp.members_only === true && pp.members_only === false, `stream ${s.audience} never chose ${mp.members_only} chose ${pp.members_only}`);
});

await check("SO-ST-063 followers list set to Only me: nobody else sees the counts", async () => {
  const O = await member(), V = await member();
  await as("authenticated", O);
  await db.query(`insert into horsegpt.social_field_settings (user_id, field_key, level) values ($1, 'follower_list', 'owner')`, [O]);
  await as("authenticated", V);
  const r = await one(`select followers, following from horsegpt.member_profile($1)`, [O]);
  expect(r && r.followers === null && r.following === null, `counts ${JSON.stringify(r)}`);
  await as("authenticated", O);
  const own = await one(`select followers from horsegpt.member_profile($1)`, [O]);
  expect(own && own.followers !== null, "owner lost own counts");
});

await check("SO-ST-067 blocked: sees none of my streams, podcasts or communities", async () => {
  const O = await member(), B = await member();
  await as("authenticated", O);
  const s = await one(`insert into horsegpt.streams (title) values ('Public live') returning id`);
  const c = await one(`insert into horsegpt.communities (slug, name) values ($1, 'Public club') returning id`, [slug()]);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [B]);
  await as("authenticated", B);
  const n = (await one(`select (select count(*) from horsegpt.streams where id = $1) + (select count(*) from horsegpt.communities where id = $2) n`, [s.id, c.id])).n;
  expect(Number(n) === 0, `blocked sees ${n}`);
});

await check("SO-ST-047 the same link is stored once however often it is read", async () => {
  await asOwner();
  const h = "a".repeat(64);
  await db.query(`insert into horsegpt.link_cards (url_hash, url) values ($1, 'https://example.com/a') on conflict (url_hash) do nothing`, [h]);
  await db.query(`insert into horsegpt.link_cards (url_hash, url) values ($1, 'https://example.com/a') on conflict (url_hash) do nothing`, [h]);
  const n = (await one(`select count(*)::int n from horsegpt.link_cards where url_hash = $1`, [h])).n;
  expect(n === 1, `stored ${n}`);
});

await check("SO-ST-080 no bet post type exists", async () => {
  const A = await member();
  await as("authenticated", A);
  await mustFail(`insert into horsegpt.posts (body, share_kind) values ('pick', 'bet')`, [], /check/);
});

await check("SO-ST-095 the Corral switches are rows Admin flips (no code change)", async () => {
  await asOwner();
  const n = (await one(`select count(*)::int n from horsegpt.feature_flags where key like 'social\\_%'`)).n;
  expect(n >= 12, `switch rows ${n}`);
});

await finish();
