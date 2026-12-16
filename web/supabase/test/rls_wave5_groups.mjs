// Row-level security tests for groups, barn announcements, meet, fan judging and fantasy
// (migration 20261217020000_horsegpt_wave5_groups.sql). Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_wave5_groups.mjs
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
async function rows(sql, params = []) {
  return (await db.query(sql, params)).rows;
}
async function count(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
function birthDate(yearsAgo) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - yearsAgo);
  d.setDate(d.getDate() - 2);
  return d.toISOString().slice(0, 10);
}
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const r = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  const meta = { invite_code: r.code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
const minor = () => member({ is_18_plus: false, birth_date: birthDate(15), first_name: "Jamie", last_name: "Young" });
async function admin() {
  const id = await member();
  await asOwner();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
async function memberNo(uid) {
  await asOwner();
  return (await one(`select member_no from horsegpt.accounts where user_id = $1`, [uid])).member_no;
}
async function makeGroup(owner, name = "Sample Riders Club", rule = "ask", visibility = "members") {
  await as("authenticated", owner);
  return one(`select * from horsegpt.group_create($1, 'club', 'We ride on Saturdays', $2, $3, 'Ogden', 'UT', 'https://example.org/give')`,
    [name, rule, visibility]);
}
async function joinActive(groupId, user) {
  await asOwner();
  await db.query(`insert into horsegpt.group_members (group_id, user_id, status, joined_at) values ($1, $2, 'active', now())`, [groupId, user]);
}
async function block(blocker, blocked) {
  await asOwner();
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [blocker, blocked]);
}

// ---------------------------------------------------------------------------
// groups
// ---------------------------------------------------------------------------
await check("adult creates a group (owner row added, slug made); minors and signed-out can't", async () => {
  const a = await member();
  const g = await makeGroup(a);
  assert(g.slug === "sample-riders-club", `slug ${g.slug}`);
  await as("authenticated", a);
  const p = await one(`select * from horsegpt.group_page($1)`, [g.slug]);
  assert(p.my_role === "owner" && p.member_count === 1 && p.donate_url === "https://example.org/give", "group page wrong");
  const g2 = await makeGroup(a);
  assert(g2.slug === "sample-riders-club-1", `second slug ${g2.slug}`);
  const kid = await minor();
  await as("authenticated", kid);
  await mustFail(`select * from horsegpt.group_create('Kid Club', 'club')`, [], /HG_ADULTS_ONLY/);
  await as("anon", null);
  await mustFail(`select * from horsegpt.group_create('Anon Club', 'club')`, [], /permission denied/);
  await mustFail(`select * from horsegpt.groups`, [], /permission denied/);
});

await check("donation link must be https; members can't insert or update groups directly", async () => {
  const a = await member();
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.group_create('Rescue Sample', 'rescue', null, 'open', 'members', null, null, 'http://example.org')`, [], /check constraint/);
  await mustFail(`select * from horsegpt.group_create('Rescue Sample', 'rescue', null, 'open', 'members', null, null, 'javascript:alert(1)')`, [], /check constraint/);
  await mustFail(`insert into horsegpt.groups (slug, name) values ('direct-insert', 'Direct')`, [], /permission denied/);
  const g = await makeGroup(a);
  await mustFail(`update horsegpt.groups set name = 'x' where id = $1`, [g.id], /permission denied/);
});

await check("open group: one tap join; ask group: request, admin accepts; invite-only refuses", async () => {
  const a = await member(); const b = await member(); const c = await member();
  const open = await makeGroup(a, "Open Sample Club", "open");
  const ask = await makeGroup(a, "Ask Sample Club", "ask");
  const inv = await makeGroup(a, "Invite Sample Club", "invite");
  await as("authenticated", b);
  assert((await one(`select horsegpt.group_join($1) s`, [open.id])).s === "active", "open join");
  assert((await one(`select horsegpt.group_join($1, 'Hi') s`, [ask.id])).s === "requested", "ask join");
  await mustFail(`select horsegpt.group_join($1)`, [inv.id], /HG_INVITE_ONLY/);
  // requester can't read posts yet
  assert(!(await one(`select horsegpt.in_group($1) x`, [ask.id])).x, "requested should not be in group");
  await as("authenticated", c);
  await mustFail(`select horsegpt.group_answer_request($1, $2, true)`, [ask.id, b], /HG_NOT_ALLOWED/);
  await as("authenticated", a);
  const list = await rows(`select * from horsegpt.group_member_list($1)`, [ask.id]);
  assert(list.some((m) => m.user_id === b && m.status === "requested" && m.request_note === "Hi"), "admin sees request");
  await db.query(`select horsegpt.group_answer_request($1, $2, true)`, [ask.id, b]);
  await as("authenticated", b);
  assert((await one(`select horsegpt.in_group($1) x`, [ask.id])).x, "accepted member in group");
  // invite by member number, then accept
  const cNo = await memberNo(c);
  await as("authenticated", a);
  assert((await one(`select horsegpt.group_invite($1, $2) s`, [inv.id, cNo])).s === "invited", "invite");
  await as("authenticated", c);
  assert((await one(`select horsegpt.group_join($1) s`, [inv.id])).s === "active", "invited join");
});

await check("posts: members read and write; non-members, blocked and anon can't; admin can", async () => {
  const a = await member(); const b = await member(); const out = await member(); const ad = await admin();
  const g = await makeGroup(a, "Post Sample Club", "open");
  await joinActive(g.id, b);
  await as("authenticated", b);
  const pid = (await one(`select horsegpt.group_post_add($1, 'First ride of the season') id`, [g.id])).id;
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.group_post_list($1)`, [g.id])) === 1, "owner sees post");
  assert((await count(`select count(*) n from horsegpt.group_posts where group_id = $1`, [g.id])) === 1, "table read by member");
  await as("authenticated", out);
  assert((await count(`select count(*) n from horsegpt.group_post_list($1)`, [g.id])) === 0, "non-member sees no posts (function)");
  assert((await count(`select count(*) n from horsegpt.group_posts where group_id = $1`, [g.id])) === 0, "non-member sees no posts (table)");
  await mustFail(`select horsegpt.group_post_add($1, 'hi')`, [g.id], /HG_NOT_MEMBER/);
  await mustFail(`insert into horsegpt.group_posts (group_id, body) values ($1, 'x')`, [g.id], /permission denied/);
  await block(a, b);
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.group_post_list($1)`, [g.id])) === 0, "blocked author's post hidden");
  await as("authenticated", ad);
  assert((await count(`select count(*) n from horsegpt.group_posts where id = $1`, [pid])) === 1, "admin reads post");
  await as("anon", null);
  await mustFail(`select * from horsegpt.group_posts`, [], /permission denied/);
  // author or group admin deletes; another member can't
  await asOwner();
  await db.query(`delete from horsegpt.blocks`);
  const c = await member(); await joinActive(g.id, c);
  await as("authenticated", c);
  await db.query(`select horsegpt.group_post_delete($1)`, [pid]);
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.group_posts where id = $1`, [pid])) === 1, "other member could delete");
  await db.query(`select horsegpt.group_post_delete($1)`, [pid]);
  assert((await count(`select count(*) n from horsegpt.group_posts where id = $1`, [pid])) === 0, "admin delete failed");
});

await check("group chat: bodies in the lockbox; members only; blocked sender hidden; nobody reads the table", async () => {
  const a = await member(); const b = await member(); const out = await member();
  const g = await makeGroup(a, "Chat Sample Club", "open");
  await joinActive(g.id, b);
  // (one test transaction has one clock: make the owner's join time earlier than the message)
  await db.query(`update horsegpt.group_members set joined_at = now() - interval '1 hour' where group_id = $1`, [g.id]);
  await as("authenticated", b);
  await db.query(`select horsegpt.group_chat_send($1, 'Trail ride Sunday?')`, [g.id]);
  await as("authenticated", a);
  const m = await rows(`select * from horsegpt.group_chat_messages($1)`, [g.id]);
  assert(m.length === 1 && m[0].body === "Trail ride Sunday?" && !m[0].mine, "member reads chat");
  const mine = await rows(`select * from horsegpt.my_groups()`);
  assert(mine[0].unread === 1, `unread ${mine[0].unread}`);
  await db.query(`select horsegpt.group_chat_mark_read($1)`, [g.id]);
  assert((await rows(`select * from horsegpt.my_groups()`))[0].unread === 0, "mark read");
  await mustFail(`select * from horsegpt_lockbox.group_messages`, [], /permission denied/);
  await as("authenticated", out);
  assert((await count(`select count(*) n from horsegpt.group_chat_messages($1)`, [g.id])) === 0, "non-member reads chat");
  await mustFail(`select horsegpt.group_chat_send($1, 'hi')`, [g.id], /HG_NOT_MEMBER/);
  await block(a, b);
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.group_chat_messages($1)`, [g.id])) === 0, "blocked sender visible");
  await as("anon", null);
  await mustFail(`select * from horsegpt.group_chat_messages($1)`, [g.id], /permission denied/);
});

await check("hidden groups: only members and invitees see them; search never lists them; blocked owner's group hidden", async () => {
  const a = await member(); const b = await member(); const c = await member();
  const g = await makeGroup(a, "Quiet Sample Team", "invite", "hidden");
  await as("authenticated", b);
  assert((await count(`select count(*) n from horsegpt.group_page($1)`, [g.slug])) === 0, "outsider sees hidden group");
  assert((await count(`select count(*) n from horsegpt.groups where id = $1`, [g.id])) === 0, "outsider table read");
  const bNo = await memberNo(b);
  await as("authenticated", a);
  await db.query(`select horsegpt.group_invite($1, $2)`, [g.id, bNo]);
  await as("authenticated", b);
  assert((await count(`select count(*) n from horsegpt.group_page($1)`, [g.slug])) === 1, "invitee sees hidden group");
  assert((await count(`select count(*) n from horsegpt.group_search('Quiet')`)) === 0, "search lists hidden group");
  const open = await makeGroup(a, "Findable Sample Club", "open");
  await as("authenticated", c);
  assert((await count(`select count(*) n from horsegpt.group_search('Findable')`)) === 1, "search finds open group");
  await block(c, a);
  await as("authenticated", c);
  assert((await count(`select count(*) n from horsegpt.group_page($1)`, [open.slug])) === 0, "blocked owner's group visible");
});

await check("minors: can join; shown as initials; can't be made admin; adults in the group can't message them privately", async () => {
  const a = await member(); const kid = await minor(); const c = await member();
  const g = await makeGroup(a, "Youth Sample Team", "open");
  await as("authenticated", kid);
  assert((await one(`select horsegpt.group_join($1) s`, [g.id])).s === "active", "minor join");
  await joinActive(g.id, c);
  await as("authenticated", c);
  const list = await rows(`select * from horsegpt.group_member_list($1)`, [g.id]);
  const k = list.find((m) => m.user_id === kid);
  assert(k && k.display_name === "Young rider J. Y." && k.member_no === null && k.is_young, `minor shown as ${k?.display_name}`);
  assert(k.can_message === false, "adult may message minor from group");
  assert((await one(`select horsegpt.dm_can_message($1) s`, [kid])).s === "youth_rule", "youth rule loosened by group");
  await as("authenticated", a);
  await mustFail(`select horsegpt.group_set_member($1, $2, 'admin')`, [g.id, kid], /HG_ADULTS_ONLY/);
  // inviting a minor who doesn't follow you is refused
  const g2 = await makeGroup(a, "Invite Youth Sample", "invite");
  const kidNo = await memberNo(kid);
  await as("authenticated", a);
  await mustFail(`select horsegpt.group_invite($1, $2)`, [g2.id, kidNo], /HG_YOUTH_RULE/);
});

await check("ownership group: only an owner of the horse starts it; co-owners on file get invited", async () => {
  const a = await member(); const co = await member(); const stranger = await member();
  await as("authenticated", a);
  const horse = (await one(`insert into horsegpt.animals (name) values ('Sample Fast Filly') returning id`)).id;
  await asOwner();
  await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, status) values ($1, $2, 'co_owner', 'active')`, [horse, co]);
  await as("authenticated", stranger);
  await mustFail(`select * from horsegpt.group_create('Filly Owners', 'ownership', null, 'invite', 'hidden', null, null, null, $1)`, [horse], /HG_NOT_OWNER/);
  await as("authenticated", a);
  const g = await one(`select * from horsegpt.group_create('Filly Owners', 'ownership', null, 'invite', 'hidden', null, null, null, $1)`, [horse]);
  assert((await one(`select horsegpt.group_invite_owners($1) n`, [g.id])).n === 1, "co-owner invite count");
  await as("authenticated", co);
  assert((await one(`select horsegpt.group_join($1) s`, [g.id])).s === "active", "co-owner joins");
  const p = await one(`select * from horsegpt.group_page($1)`, [g.slug]);
  assert(p.animal_name === "Sample Fast Filly", "horse name for members");
  await mustFail(`select * from horsegpt.group_create('No Horse', 'ownership')`, [], /HG_PICK_HORSE/);
});

await check("reports: group, group post, group message; admin hides; hidden ones disappear", async () => {
  const a = await member(); const b = await member(); const ad = await admin(); const out = await member();
  const g = await makeGroup(a, "Report Sample Club", "open");
  await joinActive(g.id, b);
  await as("authenticated", a);
  const pid = (await one(`select horsegpt.group_post_add($1, 'buy cheap saddles here') id`, [g.id])).id;
  const mid = (await one(`select horsegpt.group_chat_send($1, 'spam spam') id`, [g.id])).id;
  await as("authenticated", b);
  await db.query(`select horsegpt.report_item('group', $1, 'spam')`, [g.id]);
  await db.query(`select horsegpt.report_item('group_post', $1, 'spam')`, [pid]);
  await db.query(`select horsegpt.report_item('group_message', $1, 'spam')`, [mid]);
  await as("authenticated", out);
  await mustFail(`select horsegpt.report_item('group_message', $1, 'spam')`, [mid], /HG_NOT_FOUND/);
  await as("authenticated", a);
  await mustFail(`select horsegpt.report_item('group_post', $1, 'spam')`, [pid], /HG_OWN_ITEM/);
  await mustFail(`update horsegpt.group_posts set hidden_at = now() where id = $1`, [pid], /permission denied/);
  await as("authenticated", ad);
  const reps = await rows(`select * from horsegpt.admin_reports('open') where target_kind in ('group','group_post','group_message')`);
  assert(reps.length === 3, `admin sees ${reps.length} reports`);
  const gm = reps.find((r) => r.target_kind === "group_message");
  assert(gm.target_label.startsWith("Group chat:"), gm.target_label);
  const item = await one(`select * from horsegpt.admin_reported_group_item($1)`, [gm.id]);
  assert(item.body === "spam spam", "admin reads reported chat message");
  for (const r of reps) await db.query(`select horsegpt.admin_resolve_report($1, 'hide')`, [r.id]);
  await as("authenticated", b);
  assert((await count(`select count(*) n from horsegpt.group_post_list($1)`, [g.id])) === 0, "hidden post shows");
  assert((await count(`select count(*) n from horsegpt.group_chat_messages($1)`, [g.id])) === 0, "hidden message shows");
  assert((await count(`select count(*) n from horsegpt.group_page($1)`, [g.slug])) === 0, "hidden group shows");
  await as("authenticated", b);
  await mustFail(`select horsegpt.admin_reported_group_item($1)`, [gm.id], /Only an admin/);
});

// ---------------------------------------------------------------------------
// rides
// ---------------------------------------------------------------------------
await check("ride stats and sharing a ride card to a group and the feed; only your own rides", async () => {
  const a = await member(); const b = await member();
  const g = await makeGroup(a, "Ride Sample Club", "open");
  await as("authenticated", a);
  const log = (await one(`insert into horsegpt.training_logs (kind, minutes, distance_m, what, notes) values ('ride', 45, 8046.72, 'Long trot sets', 'private note') returning id`)).id;
  await db.query(`insert into horsegpt.training_logs (kind, minutes, distance_m) values ('trail', 30, 1000)`);
  const s = await one(`select * from horsegpt.ride_stats()`);
  assert(s.rides === 2 && s.minutes === 75 && Number(s.distance_m) > 9000, `stats ${JSON.stringify(s)}`);
  const card = (await one(`select horsegpt.ride_card($1) c`, [log])).c;
  assert(card.minutes === 45 && !("notes" in card), "card leaks notes");
  const gp = (await one(`select horsegpt.ride_share($1, $2, 'Good day') id`, [log, g.id])).id;
  assert((await one(`select share_kind from horsegpt.group_posts where id = $1`, [gp])).share_kind === "ride", "group ride card");
  const fp = (await one(`select horsegpt.ride_share($1, null, 'Good day') id`, [log])).id;
  assert((await one(`select body from horsegpt.posts where id = $1`, [fp])).body.includes("45 min"), "feed post body");
  await db.query(`select horsegpt.ride_stats_share($1)`, [g.id]);
  await as("authenticated", b);
  await mustFail(`select horsegpt.ride_share($1, null, 'x')`, [log], /HG_NOT_FOUND/);
  assert((await one(`select * from horsegpt.ride_stats()`)).rides === 0, "other rider's stats");
});

// ---------------------------------------------------------------------------
// barn announcements
// ---------------------------------------------------------------------------
async function barnWithPeople() {
  const owner = await member(); const client = await member(); const staff = await member(); const out = await member();
  const mgr = await member();
  await as("authenticated", owner);
  const barn = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample Creek Barn') returning id`, [`b-${randomUUID().slice(0, 8)}`])).id;
  await asOwner();
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at) values ($1, $2, 'client', now()), ($1, $3, 'staff', now()), ($1, $4, 'manager', now())`, [barn, client, staff, mgr]);
  return { owner, client, staff, out, mgr, barn };
}

await check("barn announcement: owner or manager sends to clients; clients get a notice; staff, outsiders and anon don't see it", async () => {
  const { owner, client, staff, out, mgr, barn } = await barnWithPeople();
  await as("authenticated", owner);
  const barns = await rows(`select * from horsegpt.my_announce_barns()`);
  assert(barns.length === 1 && barns[0].clients === 1, `announce barns ${JSON.stringify(barns)}`);
  const id = (await one(`select horsegpt.barn_announce($1, 'clients', 'Farrier Tuesday', 'Have horses in by 8') id`, [barn])).id;
  assert((await one(`select sent_count from horsegpt.barn_announcements where id = $1`, [id])).sent_count === 1, "sent count");
  await as("authenticated", client);
  assert((await count(`select count(*) n from horsegpt.barn_announcements_list()`)) === 1, "client sees it");
  assert((await count(`select count(*) n from horsegpt.notifications where kind = 'barn_announcement'`)) === 1, "client notice");
  await mustFail(`select horsegpt.barn_announce($1, 'everyone', 'x', 'y')`, [barn], /HG_NOT_ALLOWED/);
  await as("authenticated", staff);
  assert((await count(`select count(*) n from horsegpt.barn_announcements_list()`)) === 0, "staff sees clients-only");
  await mustFail(`select horsegpt.barn_announce($1, 'everyone', 'x', 'y')`, [barn], /HG_NOT_ALLOWED/);
  await as("authenticated", out);
  assert((await count(`select count(*) n from horsegpt.barn_announcements`)) === 0, "outsider reads table");
  await as("authenticated", mgr);
  await db.query(`select horsegpt.barn_announce($1, 'staff', 'Staff meeting', 'Noon in the tack room')`, [barn]);
  await as("authenticated", staff);
  assert((await count(`select count(*) n from horsegpt.barn_announcements_list()`)) === 1, "staff sees staff one");
  await as("anon", null);
  await mustFail(`select * from horsegpt.barn_announcements`, [], /permission denied/);
});

await check("barn announcement: blocked client sees nothing from the blocked sender; reporting works", async () => {
  const { owner, client, barn } = await barnWithPeople();
  await as("authenticated", owner);
  const id = (await one(`select horsegpt.barn_announce($1, 'everyone', 'Show day', 'Trailer leaves at 6') id`, [barn])).id;
  await as("authenticated", client);
  await db.query(`select horsegpt.report_item('barn_announcement', $1, 'other')`, [id]);
  await block(client, owner);
  await as("authenticated", client);
  assert((await count(`select count(*) n from horsegpt.barn_announcements_list()`)) === 0, "blocked sender's announcement shows");
});

// ---------------------------------------------------------------------------
// meet
// ---------------------------------------------------------------------------
await check("meet: off by default; 18+ only in the database; minors and unknown-age can't switch on or see cards", async () => {
  const a = await member(); const kid = await minor(); const noAge = await member({ is_18_plus: undefined });
  await as("authenticated", a);
  assert((await one(`select * from horsegpt.meet_status()`)).status === "off", "default off");
  await as("authenticated", kid);
  assert((await one(`select * from horsegpt.meet_status()`)).status === "not_allowed", "minor status");
  await mustFail(`select horsegpt.meet_set(true, 'hi')`, [], /HG_ADULTS_ONLY/);
  await mustFail(`insert into horsegpt.meet_profiles (is_on) values (true)`, [], /HG_ADULTS_ONLY/);
  assert((await count(`select count(*) n from horsegpt.meet_cards()`)) === 0, "minor sees cards");
  await as("authenticated", noAge);
  assert((await one(`select * from horsegpt.meet_status()`)).status === "not_allowed", "unknown age allowed");
  await mustFail(`select horsegpt.meet_set(true)`, [], /HG_ADULTS_ONLY/);
});

await check("meet: only opted-in adults see each other; mutual interest before messaging; block and report", async () => {
  const a = await member(); const b = await member(); const c = await member(); const ad = await admin();
  await as("authenticated", a);
  await db.query(`select horsegpt.meet_set(true, 'Barrel racer looking for riding buddies', array['riding_buddy','dating'], 'Barrels', 'UT')`);
  await as("authenticated", c);
  assert((await count(`select count(*) n from horsegpt.meet_cards()`)) === 0, "not-opted-in sees cards");
  assert((await count(`select count(*) n from horsegpt.meet_profiles where user_id = $1`, [a])) === 0, "not-opted-in reads table");
  await as("authenticated", b);
  await db.query(`select horsegpt.meet_set(true, 'Trail rider', array['friends'], null, 'UT')`);
  const cards = await rows(`select * from horsegpt.meet_cards()`);
  assert(cards.length === 1 && cards[0].user_id === a, "b sees a");
  await mustFail(`select horsegpt.meet_message($1)`, [a], /HG_NOT_MATCHED/);
  assert((await one(`select horsegpt.meet_choose($1, 'interested') s`, [a])).s === "saved", "first interest");
  assert((await count(`select count(*) n from horsegpt.meet_cards()`)) === 0, "chosen card gone");
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.meet_choices where target = $1`, [a])) === 0, "a can see b's interest in table");
  assert((await one(`select horsegpt.meet_choose($1, 'interested') s`, [b])).s === "match", "mutual = match");
  assert((await count(`select count(*) n from horsegpt.meet_matches()`)) === 1, "match listed");
  const thread = (await one(`select horsegpt.meet_message($1) t`, [b])).t;
  assert(thread, "dm thread opened");
  await db.query(`select horsegpt.report_item('meet_profile', $1, 'fake')`, [b]);
  await block(a, b);
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.meet_matches()`)) === 0, "blocked match shows");
  await mustFail(`select horsegpt.meet_message($1)`, [b], /HG_NOT_MATCHED/);
  await as("authenticated", ad);
  const r = await one(`select * from horsegpt.admin_reports('open') where target_kind = 'meet_profile'`);
  await db.query(`select horsegpt.admin_resolve_report($1, 'hide')`, [r.id]);
  await as("authenticated", c);
  await db.query(`select horsegpt.meet_set(true, 'New here')`);
  const seen = await rows(`select user_id from horsegpt.meet_cards()`);
  assert(seen.length === 1 && seen[0].user_id === a, "hidden card still shown");
  await mustFail(`update horsegpt.meet_profiles set hidden_at = null where user_id = $1`, [c], /permission denied|admin/);
});

await check("meet: a member who turns out to be under 18 disappears from Meet at once", async () => {
  const a = await member(); const b = await member();
  for (const u of [a, b]) { await as("authenticated", u); await db.query(`select horsegpt.meet_set(true, 'hi')`); }
  await asOwner();
  await db.query(`alter table horsegpt.accounts disable trigger accounts_guard_age`);
  await db.query(`update horsegpt.accounts set adult_on = current_date + 300 where user_id = $1`, [b]);
  await db.query(`alter table horsegpt.accounts enable trigger accounts_guard_age`);
  await as("authenticated", a);
  assert((await count(`select count(*) n from horsegpt.meet_cards()`)) === 0, "minor card shown");
  await as("authenticated", b);
  assert((await one(`select * from horsegpt.meet_status()`)).status === "not_allowed", "minor status");
});

// ---------------------------------------------------------------------------
// fan judging and fantasy
// ---------------------------------------------------------------------------
// Seeded as the database owner (as a producer's show office would), so the rules under test are the readers'.
async function showWithField(owner, starts = 7) {
  await asOwner();
  await db.query(`set local session_replication_role = replica`); // skip the producer check (seed only)
  const ev = (await one(`insert into horsegpt.events (owner_id, name, slug, starts_on, status) values ($3, 'Sample Fall Classic', $1, current_date + $2::int, 'published') returning id`,
    [`ev-${randomUUID().slice(0, 8)}`, starts, owner])).id;
  await db.query(`set local session_replication_role = origin`);
  const cls = (await one(`insert into horsegpt.classes (event_id, name, discipline, show_on_horsegpt) values ($1, 'Open Reining', 'reining', true) returning id`, [ev])).id;
  const hidden = (await one(`insert into horsegpt.classes (event_id, name, show_on_horsegpt) values ($1, 'Private Class', false) returning id`, [ev])).id;
  await db.query(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, status) values
    ($1, $2, $4, 'Sample Spin Doctor', 'Sample Rider A', 'entered'), ($1, $2, $4, 'Sample Slide Away', 'Sample Rider B', 'entered'),
    ($1, $2, $4, 'Sample Gold Chip', 'Sample Rider C', 'entered'), ($1, $3, $4, 'Sample Secret', 'Sample Rider D', 'entered')`, [ev, cls, hidden, owner]);
  return { ev, cls };
}
async function postResults(owner, ev, cls) {
  await asOwner();
  await db.query(`insert into horsegpt.results (event_id, class_id, horse_name, rider_name, place, score, status, run_order) values
    ($1, $2, 'Sample Spin Doctor', 'Sample Rider A', 1, 74.5, 'official', 1),
    ($1, $2, 'Sample Slide Away', 'Sample Rider B', 3, 72.0, 'official', 2),
    ($1, $2, 'Sample Gold Chip', 'Sample Rider C', null, null, 'official', 3)`, [ev, cls]);
}

await check("fantasy: pick up to 5 from the field (hidden classes left out), points from real results, leaderboard", async () => {
  const producer = await member(); const p1 = await member(); const p2 = await member(); const kid = await minor();
  const { ev, cls } = await showWithField(producer);
  await as("authenticated", p1);
  const field = await rows(`select * from horsegpt.fantasy_field($1)`, [ev]);
  assert(field.length === 3 && !field.some((f) => f.horse_name === "Sample Secret"), `field ${field.map((f) => f.horse_name)}`);
  await db.query(`select horsegpt.fantasy_pick($1, 'Sample Spin Doctor', 'Sample Rider A')`, [ev]);
  await db.query(`select horsegpt.fantasy_pick($1, 'sample slide away', 'SAMPLE RIDER B')`, [ev]);
  await mustFail(`select horsegpt.fantasy_pick($1, 'Sample Secret', 'Sample Rider D')`, [ev], /HG_NOT_IN_FIELD/);
  await mustFail(`insert into horsegpt.fantasy_picks (event_id, horse_name, pick_key) values ($1, 'x', 'x|')`, [ev], /permission denied/);
  await as("authenticated", p2);
  await db.query(`select horsegpt.fantasy_pick($1, 'Sample Gold Chip', 'Sample Rider C')`, [ev]);
  await as("authenticated", kid);
  await db.query(`select horsegpt.fantasy_pick($1, 'Sample Slide Away', 'Sample Rider B')`, [ev]);
  await as("authenticated", p2);
  assert((await count(`select count(*) n from horsegpt.fantasy_picks where event_id = $1`, [ev])) === 1, "sees others' picks");
  await postResults(producer, ev, cls);
  await as("authenticated", p1);
  const board = await rows(`select * from horsegpt.fantasy_leaderboard($1)`, [ev]);
  assert(board[0].points === 18 && board[0].is_me && board[0].place === 1, `board ${JSON.stringify(board)}`);
  const kidRow = board.find((r) => r.points === 8);
  assert(kidRow && kidRow.display_name === "Young rider J. Y.", `minor shown as ${kidRow?.display_name}`);
  assert(board.find((r) => r.points === 0), "zero-point player listed");
  const mine = await rows(`select * from horsegpt.fantasy_my_picks($1)`, [ev]);
  assert(mine.reduce((s, r) => s + r.points, 0) === 18, "my picks points");
  await as("anon", null);
  await mustFail(`select * from horsegpt.fantasy_leaderboard($1)`, [ev], /permission denied/);
});

await check("fantasy: at most 5 picks; picks close when the event starts", async () => {
  const producer = await member(); const p = await member();
  const { ev, cls } = await showWithField(producer);
  await asOwner();
  for (let i = 0; i < 4; i++) await db.query(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, status) values ($1, $2, $4, $3, 'Sample Rider X', 'entered')`, [ev, cls, `Sample Extra ${i}`, producer]);
  await as("authenticated", p);
  const field = await rows(`select * from horsegpt.fantasy_field($1)`, [ev]);
  for (const f of field.slice(0, 5)) await db.query(`select horsegpt.fantasy_pick($1, $2, $3)`, [ev, f.horse_name, f.rider_name]);
  await mustFail(`select horsegpt.fantasy_pick($1, $2, $3)`, [ev, field[5].horse_name, field[5].rider_name], /HG_PICKS_FULL/);
  assert((await one(`select horsegpt.fantasy_pick($1, $2, $3, true) n`, [ev, field[0].horse_name, field[0].rider_name])).n === 4, "remove pick");
  const started = await showWithField(producer, 0);
  await as("authenticated", p);
  await mustFail(`select horsegpt.fantasy_pick($1, 'Sample Spin Doctor', 'Sample Rider A')`, [started.ev], /HG_PICKS_CLOSED/);
});

await check("fan judging: score a run, see the official score once posted, then locked; others' scores private; hidden classes refused", async () => {
  const producer = await member(); const f1 = await member(); const f2 = await member(); const f3 = await member();
  const { ev, cls } = await showWithField(producer, 0);
  await asOwner();
  const run = (await one(`insert into horsegpt.results (event_id, class_id, horse_name, rider_name, status, run_order) values ($1, $2, 'Sample Spin Doctor', 'Sample Rider A', 'unofficial', 1) returning id`, [ev, cls])).id;
  const hiddenCls = (await one(`select id from horsegpt.classes where event_id = $1 and not show_on_horsegpt`, [ev])).id;
  const secret = (await one(`insert into horsegpt.results (event_id, class_id, horse_name, status) values ($1, $2, 'Sample Secret', 'official') returning id`, [ev, hiddenCls])).id;
  for (const [u, s] of [[f1, 73], [f2, 71.5], [f3, 75]]) {
    await as("authenticated", u);
    await db.query(`select horsegpt.fan_score_set($1, $2)`, [run, s]);
  }
  await as("authenticated", f1);
  await mustFail(`select horsegpt.fan_score_set($1, 70)`, [secret], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.fan_score_set($1, 2000)`, [run], /HG_BAD_SCORE/);
  await mustFail(`insert into horsegpt.fan_scores (result_id, class_id, score) values ($1, $2, 1)`, [run, cls], /permission denied/);
  assert((await count(`select count(*) n from horsegpt.fan_scores where result_id = $1`, [run])) === 1, "reads others' scores");
  let b = await one(`select * from horsegpt.fan_class_board($1)`, [cls]);
  assert(Number(b.my_score) === 73 && b.official_score === null && Number(b.fan_avg) === 73.17 && b.fans === 3, `board ${JSON.stringify(b)}`);
  const classes = await rows(`select * from horsegpt.fan_classes($1)`, [ev]);
  assert(classes.length === 1 && classes[0].scored_by_me === 1, "fan classes");
  await asOwner();
  await db.query(`update horsegpt.results set status = 'official', score = 74.5, place = 1 where id = $1`, [run]);
  await as("authenticated", f1);
  b = await one(`select * from horsegpt.fan_class_board($1)`, [cls]);
  assert(Number(b.official_score) === 74.5 && b.official, "official score shown");
  await mustFail(`select horsegpt.fan_score_set($1, 74)`, [run], /HG_LOCKED/);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
