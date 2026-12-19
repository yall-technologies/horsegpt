// Corral W37 (Phase 3 Track A), S21: join questions, auto approve, rules, channels, anonymous posts, held words, sub-groups.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_groups_plus.mjs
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
async function group(owner, rule = "ask") {
  await as("authenticated", owner);
  return one(`select * from horsegpt.group_create($1, 'club', 'Weekend rides', $2, 'members')`, [`Sample Club ${randomUUID().slice(0, 6)}`, rule]);
}
async function joinActive(g, u) { await asOwner(); await db.query(`insert into horsegpt.group_members (group_id, user_id, status, joined_at) values ($1, $2, 'active', now())`, [g, u]); }

await check("join questions: answers are private to the writer and the group's admins; answering all approves when the rule is on", async () => {
  const O = await member(), J = await member(), X = await member();
  const g = await group(O);
  await as("authenticated", O);
  const q = await one(`insert into horsegpt.group_questions (group_id, question) values ($1, 'What do you ride?') returning id`, [g.id]);
  await db.query(`insert into horsegpt.group_auto_rules (group_id, kind) values ($1, 'approve_if_answered')`, [g.id]);
  await as("authenticated", J);
  await db.query(`select horsegpt.group_join($1, 'hi')`, [g.id]);
  await mustFail(`insert into horsegpt.group_questions (group_id, question) values ($1, 'Mine?')`, [g.id], /row-level security/);
  await db.query(`insert into horsegpt.group_answers (question_id, answer) values ($1, 'Barrels')`, [q.id]);
  await asOwner();
  const st = (await one(`select status from horsegpt.group_members where group_id = $1 and user_id = $2`, [g.id, J])).status;
  expect(st === "active", `status ${st}`);
  await as("authenticated", X);
  expect((await one(`select count(*)::int n from horsegpt.group_answers`)).n === 0, "answers leak");
  await as("authenticated", O);
  expect((await one(`select count(*)::int n from horsegpt.group_answers where question_id = $1`, [q.id])).n === 1, "admin can't read answers");
});

await check("anonymous posts need the owner's yes and the Admin switch; others see Anonymous member, admins see the writer", async () => {
  const O = await member(), M = await member(), V = await member();
  const g = await group(O, "open");
  await joinActive(g.id, M); await joinActive(g.id, V);
  await as("authenticated", M);
  await mustFail(`select horsegpt.group_post_add_plus($1, 'secret question', true)`, [g.id], /HG_OFF/);
  await mustFail(`select horsegpt.group_settings_plus($1, null, true)`, [g.id], /HG_NOT_YOURS/);
  await as("authenticated", O);
  await db.query(`select horsegpt.group_settings_plus($1, null, true)`, [g.id]);
  await as("authenticated", M);
  const id = (await one(`select horsegpt.group_post_add_plus($1, 'secret question', true) id`, [g.id])).id;
  await as("authenticated", V);
  const seen = await one(`select author, author_name, anonymous from horsegpt.group_post_list_plus($1) where id = $2`, [g.id, id]);
  expect(seen.author === null && seen.author_name === "Anonymous member" && seen.anonymous, `viewer ${JSON.stringify(seen)}`);
  const old = await one(`select author from horsegpt.group_post_list($1) where id = $2`, [g.id, id]);
  expect(old.author === null, "old list leaks the writer");
  await as("authenticated", O);
  expect((await one(`select author from horsegpt.group_post_list_plus($1) where id = $2`, [g.id, id])).author === M, "group admin can't see writer");
  await flag("social_group_anonymous", false);
  try { await as("authenticated", M); await mustFail(`select horsegpt.group_post_add_plus($1, 'again', true)`, [g.id], /HG_OFF/); }
  finally { await flag("social_group_anonymous", true); }
});

await check("channels filter posts; held words hide a post for review; rules are readable; sub-groups need a group you run", async () => {
  const O = await member(), M = await member(), Z = await member();
  const g = await group(O, "open"), other = await group(Z, "open");
  await joinActive(g.id, M);
  await as("authenticated", O);
  const ch = await one(`insert into horsegpt.group_channels (group_id, name) values ($1, 'Sales') returning id`, [g.id]);
  await db.query(`insert into horsegpt.group_rules (group_id, title) values ($1, 'Be kind')`, [g.id]);
  await db.query(`insert into horsegpt.group_auto_rules (group_id, kind, words) values ($1, 'hold_posts_with_words', '{scamword}')`, [g.id]);
  await mustFail(`select horsegpt.group_settings_plus($1, $2, false)`, [g.id, other.id], /HG_NOT_YOURS/);
  await as("authenticated", M);
  const inCh = (await one(`select horsegpt.group_post_add_plus($1, 'Saddle for sale', false, $2) id`, [g.id, ch.id])).id;
  const held = (await one(`select horsegpt.group_post_add_plus($1, 'cheap scamword deal') id`, [g.id])).id;
  expect((await one(`select count(*)::int n from horsegpt.group_rules where group_id = $1`, [g.id])).n === 1, "rules hidden from members");
  const list = (await db.query(`select id from horsegpt.group_post_list_plus($1, $2)`, [g.id, ch.id])).rows.map((r) => r.id);
  expect(list.length === 1 && list[0] === inCh, `channel list ${list}`);
  await as("authenticated", Z);
  await joinActive(g.id, Z);
  await as("authenticated", Z);
  expect(!(await db.query(`select id from horsegpt.group_post_list_plus($1)`, [g.id])).rows.some((r) => r.id === held), "held post shows");
});

await finish();
