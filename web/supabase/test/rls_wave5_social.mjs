// Row-level security tests for the wave 5 social helpers (migration 20261217010000_horsegpt_wave5_social.sql),
// on top of the live social backend. Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_wave5_social.mjs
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
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function count(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
async function makeInvite(email, createdBy = null) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash, created_by) values (horsegpt.email_hash($1), $2) returning code`,
    [email, createdBy]);
  return r.rows[0].code;
}
async function signUp(code, email, extra = {}) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function member(extra = {}, invitedBy = null) {
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email, invitedBy), email, extra);
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
function birthDate(yearsAgo) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - yearsAgo);
  d.setDate(d.getDate() - 2);
  return d.toISOString().slice(0, 10);
}
async function page(owner, kind = "farm", extra = "") {
  await as("authenticated", owner);
  const slug = `p-${randomUUID().slice(0, 8)}`;
  const r = await one(`insert into horsegpt.profiles (kind, slug, name ${extra ? ", visibility" : ""}) values ($1, $2, 'Test Page' ${extra ? ", $3" : ""}) returning id`,
    extra ? [kind, slug, extra] : [kind, slug]);
  return r.id;
}

async function post(author, body, extra = {}) {
  await as("authenticated", author);
  const cols = ["body", ...Object.keys(extra)];
  const vals = [body, ...Object.values(extra)];
  const r = await one(`insert into horsegpt.posts (${cols.join(",")}) values (${cols.map((_, i) => `$${i + 1}`).join(",")}) returning id`, vals);
  return r.id;
}
async function follow(who, kind, target) {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ($1, $2)`, [kind, target]);
}
const ids = async (sql, params) => (await db.query(sql, params)).rows.map((r) => r.id);

// ---------------------------------------------------------------------------
await check("feed: following a page brings its tagged posts in (with the reason); stranger sees it only under Everyone", async () => {
  await asOwner();
  const owner = await member(); const fan = await member(); const stranger = await member();
  const pid = await page(owner);
  const p = await post(owner, "barn news");
  await db.query(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'profile', $2)`, [p, pid]);
  await follow(fan, "profile", pid);
  const row = await one(`select * from horsegpt.social_posts('following') where id = $1`, [p]);
  assert(row && row.reason === "You follow Test Page", `fan feed row ${JSON.stringify(row)}`);
  assert(row.tags.some((t) => t.kind === "profile" && t.id === pid), "tag missing");
  assert(row.author_member_no > 0 && row.author_name, "author name/number missing");
  await as("authenticated", stranger);
  assert(!(await ids(`select id from horsegpt.social_posts('following')`)).includes(p), "stranger following feed has it");
  assert((await ids(`select id from horsegpt.social_posts('everyone')`)).includes(p), "stranger everyone feed lacks it");
});

await check("followers-only post with a photo: follower sees post and file, non-follower sees neither", async () => {
  await asOwner();
  const a = await member(); const f = await member(); const n = await member();
  const path = `${a}/x/0-photo.jpg`;
  const p = await post(a, "for followers", { audience: "followers", media: [path] });
  await follow(f, "member", a);
  assert((await ids(`select id from horsegpt.social_posts('post', null, 1, $1)`, [p])).length === 1, "follower can't open it");
  assert((await one(`select horsegpt.post_media_ok($1) ok`, [path])).ok, "follower can't read the photo");
  await as("authenticated", n);
  assert((await ids(`select id from horsegpt.social_posts('post', null, 1, $1)`, [p])).length === 0, "non-follower opened it");
  assert((await ids(`select id from horsegpt.social_posts('everyone')`)).every((x) => x !== p), "non-follower everyone feed has it");
  assert(!(await one(`select horsegpt.post_media_ok($1) ok`, [path])).ok, "non-follower can read the photo");
  await mustFail(`insert into horsegpt.post_comments (post_id, body) values ($1, 'hi')`, [p], /row-level security/);
});

await check("comments and reactions: counts, my reaction, names; the author is notified with the actor's name", async () => {
  await asOwner();
  const a = await member(); const b = await member();
  const p = await post(a, "look at this");
  await as("authenticated", b);
  await db.query(`insert into horsegpt.post_comments (post_id, body) values ($1, 'nice horse')`, [p]);
  await db.query(`insert into horsegpt.post_reactions (post_id, kind) values ($1, 'love')`, [p]);
  const row = await one(`select * from horsegpt.social_posts('post', null, 1, $1)`, [p]);
  assert(row.comments === 1 && row.reactions.love === 1 && row.my_reaction === "love", JSON.stringify(row));
  const c = await one(`select * from horsegpt.social_comments($1)`, [p]);
  assert(c.body === "nice horse" && c.mine && c.author_name, JSON.stringify(c));
  await db.query(`update horsegpt.post_reactions set kind = 'congrats' where post_id = $1`, [p]);
  await as("authenticated", a);
  const notes = (await db.query(`select * from horsegpt.social_notifications()`)).rows;
  assert(notes.some((x) => x.kind === "new_comment" && x.actor_name && x.link === `/posts/${p}`), JSON.stringify(notes));
  // someone else's notifications are not readable
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.social_notifications()`)).rows.every((x) => x.kind !== "new_comment"), "b sees a's notification");
});

await check("messages: two members talk; a third member reads nothing and can't send; thread card shows read time", async () => {
  await asOwner();
  const a = await member(); const b = await member(); const c = await member();
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  await db.query(`select horsegpt.dm_send($1, 'hello there')`, [t]);
  const card = await one(`select * from horsegpt.dm_thread_card($1)`, [t]);
  assert(card.other_id === b && card.can_message === "ok" && card.other_member_no > 0, JSON.stringify(card));
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.dm_messages($1)`, [t])).rows[0].body === "hello there", "b can't read");
  await db.query(`select horsegpt.dm_mark_read($1)`, [t]);
  await as("authenticated", a);
  assert((await one(`select other_read_at from horsegpt.dm_thread_card($1)`, [t])).other_read_at, "read time missing");
  await as("authenticated", c);
  assert((await db.query(`select * from horsegpt.dm_thread_card($1)`, [t])).rowCount === 0, "c sees the thread card");
  assert((await db.query(`select * from horsegpt.dm_messages($1)`, [t])).rowCount === 0, "c reads messages");
  await mustFail(`select horsegpt.dm_send($1, 'sneaky')`, [t], /Thread not found/);
});

await check("under-18 rule: an adult the teen doesn't follow can't message them; after the teen follows and has a linked parent, they can", async () => {
  await asOwner();
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  const adult = await member();
  await as("authenticated", adult);
  assert((await one(`select * from horsegpt.social_relation($1)`, [teen])).can_message === "youth_rule", "youth rule not shown");
  await mustFail(`select horsegpt.dm_open($1)`, [teen], /youth_rule/);
  await follow(teen, "member", adult);
  await as("authenticated", adult);
  assert((await one(`select * from horsegpt.social_relation($1)`, [teen])).can_message === "youth_rule", "no linked parent, but can message");
  await asOwner();
  const parent = await member();
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
                  select gp.link_id, gt.link_id, now() from horsegpt_lockbox.links gp, horsegpt_lockbox.links gt
                  where gp.user_id = $1 and gt.user_id = $2`, [parent, teen]);
  await as("authenticated", adult);
  const rel = await one(`select * from horsegpt.social_relation($1)`, [teen]);
  assert(rel.can_message === "ok" && rel.follows_me && !rel.i_follow, JSON.stringify(rel));
});

await check("report a post: admin queue has it; admin hides; author sees Hidden with the rule; others don't see it", async () => {
  await asOwner();
  const a = await member(); const r = await member(); const ad = await admin();
  const p = await post(a, "buy cheap stuff");
  await as("authenticated", r);
  await db.query(`select horsegpt.report_item('post', $1, 'spam', 'looks like spam')`, [p]);
  await as("authenticated", ad);
  const rep = (await db.query(`select * from horsegpt.admin_reports('open')`)).rows.find((x) => x.target_id === p);
  assert(rep && rep.target_kind === "post", "not in the admin queue");
  await db.query(`select horsegpt.admin_resolve_report($1, 'hide')`, [rep.id]);
  const asAdmin = await one(`select * from horsegpt.social_posts('post', null, 1, $1)`, [p]);
  assert(asAdmin.hidden && asAdmin.hidden_reason === null, "admin should see hidden without the owner note");
  await as("authenticated", a);
  const own = await one(`select * from horsegpt.social_posts('post', null, 1, $1)`, [p]);
  assert(own.hidden && own.hidden_reason === "spam", JSON.stringify(own));
  assert((await ids(`select id from horsegpt.social_posts('following')`)).includes(p), "author lost their hidden post");
  await as("authenticated", r);
  assert((await ids(`select id from horsegpt.social_posts('everyone')`)).every((x) => x !== p), "hidden post still shown");
  assert((await db.query(`select * from horsegpt.social_posts('post', null, 1, $1)`, [p])).rowCount === 0, "hidden post opens");
  await mustFail(`select horsegpt.social_hidden_reason('post', $1, $2)`, [p, a], /permission denied/);
});

await check("block: their posts, comments and follow lists vanish both ways; unblock brings them back", async () => {
  await asOwner();
  const a = await member(); const b = await member();
  const p = await post(b, "from b");
  await as("authenticated", a);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [b]);
  assert((await ids(`select id from horsegpt.social_posts('everyone')`)).every((x) => x !== p), "blocked member's post shows");
  assert((await db.query(`select * from horsegpt.social_follow_list($1, 'followers')`, [b])).rowCount === 0, "lists of a blocked member show");
  const rel = await one(`select * from horsegpt.social_relation($1)`, [b]);
  assert(rel.blocked && rel.can_message === "unavailable", JSON.stringify(rel));
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.social_posts('author', null, 20, null, $1)`, [a])).rowCount === 0, "blocked side sees posts");
  await as("authenticated", a);
  await db.query(`delete from horsegpt.blocks where blocked = $1`, [b]);
  assert((await ids(`select id from horsegpt.social_posts('everyone')`)).includes(p), "unblock didn't bring it back");
});

await check("mute: muted member left out of both feeds but the post still opens; mute list has their name", async () => {
  await asOwner();
  const a = await member(); const b = await member();
  const p = await post(b, "noisy");
  await follow(a, "member", b);
  await db.query(`insert into horsegpt.mutes (target_kind, target_id) values ('member', $1)`, [b]);
  assert((await ids(`select id from horsegpt.social_posts('following')`)).every((x) => x !== p), "muted in following");
  assert((await ids(`select id from horsegpt.social_posts('everyone')`)).every((x) => x !== p), "muted in everyone");
  assert((await ids(`select id from horsegpt.social_posts('post', null, 1, $1)`, [p])).length === 1, "muted post won't open");
  const m = await one(`select * from horsegpt.social_my_mutes()`);
  assert(m.target_id === b && m.name && m.member_no > 0, JSON.stringify(m));
  assert((await one(`select muted from horsegpt.social_relation($1)`, [b])).muted, "relation doesn't say muted");
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.social_my_mutes()`)).rowCount === 0, "b sees a's mutes");
  await mustFail(`insert into horsegpt.mutes (muter, target_kind, target_id) values ($1, 'member', $2)`, [a, b], /permission denied|row-level/);
});

await check("follow lists: private follows hidden from others; teen followers hidden from unconnected adults", async () => {
  await asOwner();
  const star = await member(); const pub = await member(); const priv = await member(); const viewer = await member();
  const teen = await member({ is_18_plus: false, birth_date: birthDate(14) });
  await follow(pub, "member", star);
  await as("authenticated", priv);
  await db.query(`insert into horsegpt.follows (target_kind, target_id, is_private) values ('member', $1, true)`, [star]);
  await follow(teen, "member", star);
  await as("authenticated", viewer);
  const seen = await ids(`select id from horsegpt.social_follow_list($1, 'followers')`, [star]);
  assert(seen.includes(pub) && !seen.includes(priv) && !seen.includes(teen), `viewer saw ${seen}`);
  await as("authenticated", priv);
  assert((await ids(`select id from horsegpt.social_follow_list($1, 'following')`, [priv])).includes(star), "own private follow missing");
  await as("authenticated", star);
  assert(!(await ids(`select id from horsegpt.social_follow_list($1, 'followers')`, [star])).includes(priv), "private follower shown to the followed");
});

await check("who has me: client listings show; opt out removes them and refuses new ones; staff stays; opt back in", async () => {
  await asOwner();
  const biz = await member(); const me = await member(); const other = await member();
  const pid = await page(biz);
  const pid2 = await page(biz);
  await asOwner();
  await db.query(`insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'client', 'active'), ($3, $2, 'staff', 'active')`, [pid, me, pid2]);
  await as("authenticated", me);
  const list = (await db.query(`select * from horsegpt.who_has_me()`)).rows;
  assert(list.length === 2 && list.every((x) => !x.opted_out), JSON.stringify(list));
  await as("authenticated", other);
  assert((await db.query(`select * from horsegpt.who_has_me()`)).rowCount === 0, "other member sees my listings");
  await as("authenticated", me);
  assert((await one(`select horsegpt.contact_optout_set(true) n`)).n === 1, "client row not removed");
  const after = (await db.query(`select * from horsegpt.who_has_me()`)).rows;
  assert(after.length === 1 && after[0].role === "staff" && after[0].opted_out, JSON.stringify(after));
  await asOwner();
  await mustFail(`insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'client', 'active')`, [pid, me], /HG_CONTACT_OPTOUT/);
  await as("authenticated", me);
  await db.query(`select horsegpt.contact_optout_set(false)`);
  await asOwner();
  await db.query(`insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'client', 'invited')`, [pid, me]);
});

await check("private notes about a member stay with their writer", async () => {
  await asOwner();
  const a = await member(); const b = await member();
  await as("authenticated", a);
  await db.query(`select horsegpt.note_set('member', $1, 'met at the Abilene show')`, [b]);
  assert((await one(`select note from horsegpt.note_list('member', $1)`, [b])).note === "met at the Abilene show", "note missing");
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.note_list('member', $1)`, [b])).rowCount === 0, "b reads a's note");
});

await check("signed out: every new function refused", async () => {
  await as("anon", null);
  for (const f of ["horsegpt.social_posts('everyone')", "horsegpt.social_comments(gen_random_uuid())", "horsegpt.social_notifications()",
    "horsegpt.social_relation(gen_random_uuid())", "horsegpt.social_follow_list(gen_random_uuid(), 'followers')",
    "horsegpt.social_my_mutes()", "horsegpt.dm_thread_card(gen_random_uuid())", "horsegpt.who_has_me()",
    "horsegpt.contact_optout_set(true)", "horsegpt.social_page_visible(gen_random_uuid())"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
  await mustFail(`select 1 from horsegpt.posts limit 1`, [], /permission denied/);
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
