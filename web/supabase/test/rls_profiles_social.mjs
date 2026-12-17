// Row-level security tests for profiles and setup, invites, social and safety
// (migration 20261216140000_horsegpt_profiles_social.sql). Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_profiles_social.mjs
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

// ---------------------------------------------------------------------------
// accounts, age, youth
// ---------------------------------------------------------------------------
await check("sign-up: 13 to 17 allowed with a birth date (only the turn-18 day kept); under 13 and no age refused", async () => {
  await asOwner();
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  const a = await one(`select is_18_plus, adult_on from horsegpt.accounts where user_id = $1`, [teen]);
  assert(a.is_18_plus === false && a.adult_on, "teen account missing adult_on");
  const e1 = `${randomUUID()}@example.test`;
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [randomUUID(), e1, { invite_code: await makeInvite(e1), first_name: "A", last_name: "B", is_18_plus: false, birth_date: birthDate(10) }], /HG_UNDER_13/);
  const e2 = `${randomUUID()}@example.test`;
  // no age answer at all is allowed (the sign-up screen asks none); a future birth date is refused
  const noAge = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [noAge, e2, { invite_code: await makeInvite(e2), first_name: "A", last_name: "B" }]);
  assert((await one(`select is_18_plus from horsegpt.accounts where user_id = $1`, [noAge])).is_18_plus === null, "unknown age should stay unknown");
  const e4 = `${randomUUID()}@example.test`;
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [randomUUID(), e4, { invite_code: await makeInvite(e4), first_name: "A", last_name: "B", birth_date: "2099-01-01" }], /HG_AGE_CHECK/);
  // invite rules unchanged: wrong email still refused
  const e3 = `${randomUUID()}@example.test`;
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'someone-else@example.test', $2)`,
    [randomUUID(), { invite_code: await makeInvite(e3), first_name: "A", last_name: "B", is_18_plus: true }], /HG_INVITE_EMAIL/);
  await as("authenticated", teen);
  await mustFail(`update horsegpt.accounts set adult_on = null where user_id = $1`, [teen], /permission denied/);
  await db.query(`update horsegpt.accounts set competes_as = 'Casey H', name_display = 'full' where user_id = $1`, [teen]);
});

await check("member card honours name display and privacy per field (members / connections / only me)", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await db.query(`update horsegpt.accounts set city = 'Ogden', last_name = 'Hart' where user_id = $1`, [a]);
  await as("authenticated", a);
  await db.query(`update horsegpt.accounts set name_display = 'full' where user_id = $1`, [a]);
  await db.query(`insert into horsegpt.field_privacy (field, audience) values ('city', 'connections'), ('roles', 'only_me')`);
  await as("authenticated", b);
  const c = await one(`select * from horsegpt.member_card($1)`, [a]);
  assert(c.display_name === "Test Hart", `name ${c.display_name}`);
  assert(c.city === null, "city leaked to non-connection");
  assert(await count(`select count(*) n from horsegpt.field_privacy`) === 0, "B read A's privacy rows");
  await mustFail(`insert into horsegpt.field_privacy (user_id, field, audience) values ($1, 'city', 'members')`, [a], /row-level security/);
  // follow each other = connected
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [a]);
  await as("authenticated", a);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [b]);
  await as("authenticated", b);
  const c2 = await one(`select * from horsegpt.member_card($1)`, [a]);
  assert(c2.city === "Ogden", "connection can't see city");
  const p = await one(`select * from horsegpt.member_profile($1)`, [a]);
  assert(p.connected === true && p.i_follow === true, "member_profile flags wrong");
  await as("anon", null);
  await mustFail(`select * from horsegpt.member_profile($1)`, [a], /permission denied/);
});

await check("parent adds a child rider (no login): initials page, consent in lockbox; others can't touch it; release at 13+ moves the page", async () => {
  await asOwner();
  const parent = await member();
  const other = await member();
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  await as("authenticated", teen);
  await mustFail(`select * from horsegpt.guardian_add_child('Kid', 'Rider', $1::date, 'v1')`, [birthDate(8)], /HG_ADULT_ONLY/);
  await as("authenticated", parent);
  await mustFail(`select * from horsegpt.guardian_add_child('Kid', 'Rider', $1::date, '')`, [birthDate(8)], /HG_CONSENT/);
  const young = await one(`select * from horsegpt.guardian_add_child('Jamie', 'Doe', $1::date, 'v1')`, [birthDate(8)]);
  const old = await one(`select * from horsegpt.guardian_add_child('Sam', 'Doe', $1::date, 'v1')`, [birthDate(14)]);
  const pg1 = await one(`select name, is_minor, slug from horsegpt.profiles where id = $1`, [young.profile_id]);
  assert(pg1.name === "J. D." && pg1.is_minor && pg1.slug.startsWith("rider-"), JSON.stringify(pg1));
  const kids = await db.query(`select * from horsegpt.my_children()`);
  assert(kids.rowCount === 2, "parent can't list children");
  assert(kids.rows.find((k) => k.child_id === young.child_id).can_move === false, "under-13 marked movable");
  await mustFail(`select * from horsegpt.guardian_release_child($1, 'kid@example.test')`, [young.child_id], /HG_UNDER_13/);
  await mustFail(`select 1 from horsegpt_lockbox.child_riders`, [], /permission denied/);
  await as("authenticated", other);
  assert((await db.query(`select * from horsegpt.my_children()`)).rowCount === 0, "other member sees children");
  await mustFail(`select horsegpt.guardian_update_child($1, 'X')`, [young.child_id], /Not your child/);
  await mustFail(`select horsegpt.guardian_remove_child($1)`, [young.child_id], /Not your child/);
  const upd = await db.query(`update horsegpt.profiles set name = 'Jamie Doe' where id = $1`, [young.profile_id]);
  assert(upd.rowCount === 0, "other member edited child page");
  // release the 14-year-old: invite tied to their email; on sign-up the page moves
  await as("authenticated", parent);
  const inv = await one(`select * from horsegpt.guardian_release_child($1, 'sam.doe@example.test')`, [old.child_id]);
  await asOwner();
  const sam = await signUp(inv.code, "sam.doe@example.test", { is_18_plus: false, birth_date: birthDate(14), first_name: "Sam", last_name: "Doe" });
  const moved = await one(`select owner_id, is_minor from horsegpt.profiles where id = $1`, [old.profile_id]);
  assert(moved.owner_id === sam && moved.is_minor === true, "page did not move to the child");
  const tie = await one(`select count(*) filter (where end_reason = 'moved_to_own_account' and ended_at is not null) ended,
                                count(*) filter (where minor_link is not null and ended_at is null) teen_tie
                         from horsegpt_lockbox.guardian_links`);
  assert(Number(tie.ended) === 1 && Number(tie.teen_tie) === 1, JSON.stringify(tie));
  const hist = await count(`select count(*) n from horsegpt.page_revisions where page_id = $1 and reason = 'child rider moved to own account'`, [old.profile_id]);
  assert(hist === 1, "move not in page history");
  // remove the young one
  await as("authenticated", parent);
  await db.query(`select horsegpt.guardian_update_child($1, null, null, true, 'v1')`, [young.child_id]);
  await db.query(`select horsegpt.guardian_remove_child($1)`, [young.child_id]);
  await asOwner();
  assert(await count(`select count(*) n from horsegpt.profiles where id = $1`, [young.profile_id]) === 0, "child page not removed");
  assert(await count(`select count(*) n from horsegpt_lockbox.consent_records where child_id = $1 and withdrawn_at is null`, [young.child_id]) === 0, "consent not withdrawn");
});

await check("directory: members found by name or member number; teens hidden from unconnected adults; minors' pages left out", async () => {
  await asOwner();
  const a = await member({ first_name: "Zelda", last_name: "Quarry" });
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15), first_name: "Zelda", last_name: "Teen" });
  const searcher = await member();
  await as("authenticated", searcher);
  const r = await db.query(`select user_id from horsegpt.member_search('zelda')`);
  const ids = r.rows.map((x) => x.user_id);
  assert(ids.includes(a) && !ids.includes(teen), `search: ${ids}`);
  const no = await one(`select member_no from horsegpt.accounts a where user_id = $1`, [searcher]);
  await as("authenticated", teen);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [searcher]);
  await as("authenticated", searcher);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [teen]);
  const r2 = await db.query(`select user_id from horsegpt.member_search('zelda')`);
  assert(r2.rows.map((x) => x.user_id).includes(teen), "connected adult can't find the teen");
  await db.query(`insert into horsegpt.profiles (kind, slug, name, is_minor) values ('rider','rider-abc123','Z. Q.', true)`);
  await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','zq-farm','Zq Ranch')`);
  const ps = await db.query(`select name from horsegpt.page_search('z')`);
  assert(ps.rowCount === 0, "1-letter search returned rows");
  const ps2 = await db.query(`select name from horsegpt.page_search('zq')`);
  assert(ps2.rowCount === 1 && ps2.rows[0].name === "Zq Ranch", JSON.stringify(ps2.rows));
  await as("anon", null);
  await mustFail(`select * from horsegpt.member_search('zelda')`, [], /permission denied/);
  void no;
});

// ---------------------------------------------------------------------------
// setup chat
// ---------------------------------------------------------------------------
await check("setup chat: questions readable by members; answers own-only; skip -> Add later; no repeats; cap of 8; finish", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  assert(await count(`select count(*) n from horsegpt.setup_questions`) >= 30, "questions not seeded");
  assert(await count(`select count(*) n from horsegpt.setup_lists where name = 'events'`) === 1, "lists not seeded");
  await mustFail(`insert into horsegpt.setup_questions (id, role, sort, ask, spec) values ('Z9','fan',1,'x','{}')`, [], /row-level security/);
  await db.query(`select * from horsegpt.setup_start(7)`);
  let s = await one(`select * from horsegpt.setup_answer('R0', '"I''m signing up for myself"')`);
  assert(s.status === "saved" && s.asked === 1, JSON.stringify(s));
  s = await one(`select * from horsegpt.setup_answer('R2', '{"competes_as": "Casey Hart"}')`);
  s = await one(`select * from horsegpt.setup_answer('R3', null, true)`);
  assert(s.status === "skipped", JSON.stringify(s));
  s = await one(`select * from horsegpt.setup_answer('R3', '["NBHA"]')`);
  assert(s.status === "already", "skipped question asked again in the same session");
  for (const q of ["R1", "R4", "R5", "F1", "F2"]) await db.query(`select * from horsegpt.setup_answer($1, '"x"')`, [q]);
  s = await one(`select * from horsegpt.setup_answer('F3', '"Yes"')`);
  assert(s.status === "capped" && s.asked === 8, `cap: ${JSON.stringify(s)}`);
  const later = (await db.query(`select question_id from horsegpt.add_later where done_at is null order by 1`)).rows.map((r) => r.question_id);
  assert(later.join(",") === "F3,R3", `add later: ${later}`);
  await mustFail(`select * from horsegpt.setup_answer('ZZ', '"x"')`, [], /HG_BAD_QUESTION/);
  const acc = await one(`select competes_as from horsegpt.accounts where user_id = $1`, [a]);
  assert(acc.competes_as === "Casey Hart", "competes_as not filled");
  await db.query(`select horsegpt.setup_finish()`);
  assert((await one(`select setup_done_at from horsegpt.accounts where user_id = $1`, [a])).setup_done_at, "setup not finished");
  // later session: profile helper may ask the skipped one again
  await db.query(`select * from horsegpt.setup_start(3)`);
  s = await one(`select * from horsegpt.setup_answer('R3', '["NBHA"]')`);
  assert(s.status === "saved", "new session could not answer skipped question");
  await db.query(`select horsegpt.add_later_set('F3', false, now() - interval '1 minute')`);
  await mustFail(`insert into horsegpt.setup_answers (user_id, question_id, answer, session_id) values ($1, 'N1', '"x"', gen_random_uuid())`, [a], /permission denied/);
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.setup_answers`) === 0, "B sees A's answers");
  assert(await count(`select count(*) n from horsegpt.add_later`) === 0, "B sees A's add later");
  assert(await count(`select count(*) n from horsegpt.setup_progress`) === 0, "B sees A's progress");
  await as("anon", null);
  await mustFail(`select 1 from horsegpt.setup_questions`, [], /permission denied/);
  await mustFail(`select * from horsegpt.setup_start(7)`, [], /permission denied/);
});

// ---------------------------------------------------------------------------
// pages: visibility, team, delegates, claims, history, handles
// ---------------------------------------------------------------------------
await check("team-only pages: team members see them, others don't; team admin edits; viewer can't", async () => {
  await asOwner();
  const owner = await member();
  const staff = await member();
  const viewer = await member();
  const stranger = await member();
  const pid = await page(owner, "farm", "team");
  await asOwner();
  const nos = await db.query(`select user_id, member_no from horsegpt.accounts where user_id = any($1)`, [[staff, viewer]]);
  const no = Object.fromEntries(nos.rows.map((r) => [r.user_id, r.member_no]));
  await as("authenticated", stranger);
  await mustFail(`select horsegpt.team_add_member($1, $2, 'staff')`, [pid, no[staff]], /Only the page owner/);
  await as("authenticated", owner);
  await db.query(`select horsegpt.team_add_member($1, $2, 'admin')`, [pid, no[staff]]);
  await db.query(`select horsegpt.team_add_member($1, $2, 'viewer')`, [pid, no[viewer]]);
  await as("authenticated", staff);
  assert(await count(`select count(*) n from horsegpt.profiles where id = $1`, [pid]) === 0, "invited (not accepted) sees team page");
  await db.query(`select horsegpt.team_accept($1)`, [pid]);
  assert(await count(`select count(*) n from horsegpt.profiles where id = $1`, [pid]) === 1, "team member can't see team page");
  const u = await db.query(`update horsegpt.profiles set about = 'edited by team admin' where id = $1`, [pid]);
  assert(u.rowCount === 1, "team admin can't edit");
  await mustFail(`update horsegpt.profiles set owner_id = $2 where id = $1`, [pid, staff], /claim process or an admin/);
  assert((await db.query(`select * from horsegpt.team_list($1)`, [pid])).rowCount === 3, "team list wrong");
  await as("authenticated", viewer);
  await db.query(`select horsegpt.team_accept($1)`, [pid]);
  const v = await db.query(`update horsegpt.profiles set about = 'viewer edit' where id = $1`, [pid]);
  assert(v.rowCount === 0, "viewer edited");
  await as("authenticated", stranger);
  assert(await count(`select count(*) n from horsegpt.profiles where id = $1`, [pid]) === 0, "stranger sees team page");
  assert(await count(`select count(*) n from horsegpt.org_members where profile_id = $1`, [pid]) === 0, "stranger sees team list");
  await mustFail(`select * from horsegpt.team_list($1)`, [pid], /Not allowed/);
  await mustFail(`insert into horsegpt.org_members (profile_id, user_id, role) values ($1, $2, 'admin')`, [pid, stranger], /permission denied/);
  await as("authenticated", viewer);
  await db.query(`select horsegpt.team_remove($1, $2)`, [pid, viewer]);
  assert(await count(`select count(*) n from horsegpt.profiles where id = $1`, [pid]) === 0, "left member still sees page");
});

await check("delegates: owner lets a member run their pages; revoking ends it; delegates can't be self-granted", async () => {
  await asOwner();
  const owner = await member();
  const helper = await member();
  const pid = await page(owner, "business", "private");
  await as("authenticated", helper);
  await mustFail(`insert into horsegpt.delegates (delegate_id) values ($1)`, [helper], /delegates_not_self|row-level security/);
  await mustFail(`insert into horsegpt.delegates (owner_id, delegate_id) values ($1, $2)`, [owner, helper], /permission denied/);
  assert(await count(`select count(*) n from horsegpt.profiles where id = $1`, [pid]) === 0, "helper sees private page early");
  await as("authenticated", owner);
  await db.query(`insert into horsegpt.delegates (delegate_id) values ($1)`, [helper]);
  await as("authenticated", helper);
  const u = await db.query(`update horsegpt.profiles set about = 'by delegate' where id = $1`, [pid]);
  assert(u.rowCount === 1, "delegate can't edit");
  assert(await count(`select count(*) n from horsegpt.delegates`) === 1, "delegate can't see grant");
  await db.query(`delete from horsegpt.delegates where owner_id = $1`, [owner]);
  assert(await count(`select count(*) n from horsegpt.profiles where id = $1`, [pid]) === 0, "revoked delegate still sees");
});

await check("pages from uploads start unclaimed (no duplicates), uploader can't edit; claim -> admin approves -> owner moves; verified badge", async () => {
  await asOwner();
  const uploader = await member();
  const breeder = await member();
  const rival = await member();
  const boss = await admin();
  // made_from_upload_id is a foreign key to uploads since the database audit fixes: use a real upload.
  await as("authenticated", uploader);
  const upPath = `${uploader}/${randomUUID()}.jpg`;
  await db.query(`insert into storage.objects (bucket_id, name, owner) values ('records', $1, $2)`, [upPath, uploader]);
  const upId = (await one(`select upload_id from horsegpt.upload_create($1, 'image/jpeg', 1000, encode(sha256(convert_to($1, 'utf8')), 'hex'), 'paper.jpg', null, null, 'private')`, [upPath])).upload_id;
  const p1 = (await one(`select horsegpt.make_unclaimed_page('business', 'Cedar Draw Performance Horses', null, 'tx', $1) id`, [upId])).id;
  const p2 = (await one(`select horsegpt.make_unclaimed_page('business', 'cedar draw performance horses', null, 'TX') id`)).id;
  assert(p1 === p2, "second upload made a duplicate page");
  await mustFail(`select horsegpt.make_unclaimed_page('rider', 'Kid Name')`, [], /HG_BAD_KIND/);
  const u = await db.query(`update horsegpt.profiles set name = 'Mine now' where id = $1`, [p1]);
  assert(u.rowCount === 0, "uploader edited an unclaimed page");
  const d = await db.query(`delete from horsegpt.profiles where id = $1`, [p1]);
  assert(d.rowCount === 0, "uploader deleted an unclaimed page");
  await mustFail(`insert into horsegpt.profiles (kind, slug, name, claim_status) values ('farm','fake-unclaimed','X','unclaimed')`, [], /row-level security/);
  await as("authenticated", rival);
  // members can follow and favourite an unclaimed page
  await db.query(`insert into horsegpt.follows (target_kind, target_id, favorite) values ('profile', $1, true)`, [p1]);
  await mustFail(`select * from horsegpt.claim_page($1, 'website_code')`, [p1], /HG_NO_WEBSITE/);
  const rc = await one(`select * from horsegpt.claim_page($1, 'public_phone', 'call us')`, [p1]);
  await as("authenticated", breeder);
  const bc = await one(`select * from horsegpt.claim_page($1, 'domain_email')`, [p1]);
  await mustFail(`select * from horsegpt.claim_page($1, 'domain_email')`, [p1], /HG_CLAIM_OPEN/);
  assert(await count(`select count(*) n from horsegpt.page_claims`) === 1, "claimant sees others' claims");
  await mustFail(`select horsegpt.admin_decide_claim($1, 'approve')`, [bc.claim_id], /Only an admin/);
  await mustFail(`select * from horsegpt.admin_claims()`, [], /Only an admin/);
  await as("authenticated", boss);
  assert((await db.query(`select * from horsegpt.admin_claims()`)).rowCount === 2, "admin queue wrong");
  await db.query(`select horsegpt.admin_decide_claim($1, 'verify', 'domain matched')`, [bc.claim_id]);
  await mustFail(`select horsegpt.admin_decide_claim($1, 'approve')`, [rc.claim_id], /HG_NOT_OPEN/);
  const pg1 = await one(`select owner_id, claim_status, verified_at from horsegpt.profiles where id = $1`, [p1]);
  assert(pg1.owner_id === breeder && pg1.claim_status === "verified" && pg1.verified_at, JSON.stringify(pg1));
  await as("authenticated", breeder);
  const e = await db.query(`update horsegpt.profiles set about = 'Real owner' where id = $1`, [p1]);
  assert(e.rowCount === 1, "new owner can't edit");
  await mustFail(`update horsegpt.profiles set claim_status = 'claimed' where id = $1`, [p1], /claim process or an admin/);
  await mustFail(`select * from horsegpt.claim_page($1, 'domain_email')`, [p1], /HG_ALREADY_CLAIMED/);
  assert(await count(`select count(*) n from horsegpt.notifications where kind = 'claim_approved'`) === 1, "no claim notification");
  await as("authenticated", rival);
  assert((await one(`select status from horsegpt.page_claims where id = $1`, [rc.claim_id])).status === "rejected", "rival claim not closed");
});

await check("website-code claim is approved and verified by the server check (service role only)", async () => {
  await asOwner();
  const owner = await member();
  const biz = await member();
  await as("authenticated", owner);
  const p = (await one(`select horsegpt.make_unclaimed_page('business', 'Acme Tack') id`)).id;
  await asOwner();
  await db.query(`update horsegpt.profiles set website = 'https://acme.example' where id = $1`, [p]);
  await as("authenticated", biz);
  const c = await one(`select * from horsegpt.claim_page($1, 'website_code')`, [p]);
  assert(/^horsegpt-verify-[0-9a-f]{20}$/.test(c.website_code), "no code");
  await mustFail(`select horsegpt.service_verify_website_claim($1)`, [c.claim_id], /permission denied/);
  await mustFail(`select * from horsegpt.service_claim_website($1)`, [c.claim_id], /permission denied/);
  await as("service_role", null);
  const w = await one(`select * from horsegpt.service_claim_website($1)`, [c.claim_id]);
  assert(w.website === "https://acme.example" && w.website_code === c.website_code, "server can't read code");
  await db.query(`select horsegpt.service_verify_website_claim($1)`, [c.claim_id]);
  await asOwner();
  const pg1 = await one(`select owner_id, claim_status from horsegpt.profiles where id = $1`, [p]);
  assert(pg1.owner_id === biz && pg1.claim_status === "verified", JSON.stringify(pg1));
});

await check("page history: every change kept; owner and admin read it, others can't; admin hands a page back with a reason", async () => {
  await asOwner();
  const owner = await member();
  const other = await member();
  const boss = await admin();
  const pid = await page(owner);
  await as("authenticated", owner);
  await db.query(`update horsegpt.profiles set about = 'v2' where id = $1`, [pid]);
  await db.query(`update horsegpt.profiles set about = 'v3' where id = $1`, [pid]);
  assert(await count(`select count(*) n from horsegpt.page_revisions where page_id = $1`, [pid]) === 2, "owner can't see history");
  await mustFail(`insert into horsegpt.page_revisions (page_id, before, after) values ($1, '{}', '{}')`, [pid], /permission denied/);
  await as("authenticated", other);
  assert(await count(`select count(*) n from horsegpt.page_revisions where page_id = $1`, [pid]) === 0, "other sees history");
  await mustFail(`select horsegpt.admin_reassign_page($1, $2, 'stolen page')`, [pid, other], /Only an admin/);
  await as("authenticated", boss);
  await mustFail(`select horsegpt.admin_reassign_page($1, $2, 'x')`, [pid, other], /HG_REASON/);
  await db.query(`select horsegpt.admin_reassign_page($1, $2, 'proved ownership by papers')`, [pid, other]);
  assert(await count(`select count(*) n from horsegpt.page_revisions where page_id = $1 and reason = 'proved ownership by papers'`, [pid]) === 1, "admin can't see / reason missing");
  await db.query(`select horsegpt.admin_set_verified($1, true)`, [pid]);
  await as("authenticated", other);
  assert((await one(`select owner_id, claim_status from horsegpt.profiles where id = $1`, [pid])).claim_status === "verified", "badge not set");
  await mustFail(`select horsegpt.admin_set_verified($1, false)`, [pid], /Only an admin/);
});

await check("handles: one @name space; own targets only; reserved and taken names refused; minors' pages get none", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const pid = await page(a);
  await as("authenticated", a);
  assert((await one(`select horsegpt.set_handle('member', $1, 'Casey_Hart') h`, [a])).h === "casey_hart", "handle not set");
  await db.query(`select horsegpt.set_handle('profile', $1, 'cedar_draw')`, [pid]);
  await mustFail(`select horsegpt.set_handle('member', $1, 'admin')`, [a], /HG_HANDLE_TAKEN/);
  await mustFail(`select horsegpt.set_handle('member', $1, 'x!')`, [a], /HG_BAD_HANDLE/);
  await db.query(`insert into horsegpt.profiles (kind, slug, name, is_minor) values ('rider','rider-ab12cd','J. D.', true)`);
  const kid = (await one(`select id from horsegpt.profiles where slug = 'rider-ab12cd'`)).id;
  await mustFail(`select horsegpt.set_handle('profile', $1, 'kid_rider')`, [kid], /Not yours/);
  await as("authenticated", b);
  await mustFail(`select horsegpt.set_handle('member', $1, 'casey_hart')`, [b], /HG_HANDLE_TAKEN/);
  await mustFail(`select horsegpt.set_handle('profile', $1, 'stolen')`, [pid], /Not yours/);
  assert(await count(`select count(*) n from horsegpt.handles`) === 2, "B can't read handles");
  const del = await db.query(`delete from horsegpt.handles where handle = 'casey_hart'`);
  assert(del.rowCount === 0, "B deleted A's handle");
  await mustFail(`insert into horsegpt.handles (handle, target_kind, target_id, owner_id) values ('zzz','member',$1,$1)`, [b], /permission denied/);
});

// ---------------------------------------------------------------------------
// invites
// ---------------------------------------------------------------------------
await check("invite note, join-page preview (live invites only), one-tap resend of an expired invite", async () => {
  await asOwner();
  const a = await member({ first_name: "Emily", last_name: "Stone" });
  const b = await member();
  await as("authenticated", a);
  const inv = await one(`select * from horsegpt.create_invite('friend@example.test', 'Friend', 'text')`);
  await db.query(`select horsegpt.invite_set_note($1, 'I trained your horse')`, [inv.id]);
  await as("authenticated", b);
  await mustFail(`select horsegpt.invite_set_note($1, 'hijack')`, [inv.id], /Not your invite/);
  await mustFail(`select * from horsegpt.invite_resend($1)`, [inv.id], /Not your invite/);
  await as("anon", null);
  const pv = await one(`select * from horsegpt.invite_preview($1)`, [inv.code]);
  // no personal name or note before sign-in (Kinnon: nothing personal public)
  assert(pv.status === "ok" && pv.inviter_name === null && pv.note === null, JSON.stringify(pv));
  const unk = await one(`select * from horsegpt.invite_preview('nope-nope-nope')`);
  assert(unk.status === "unknown" && unk.inviter_name === null, "unknown code leaked data");
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.invite_resend($1)`, [inv.id], /HG_INVITE_LIVE/);
  await asOwner();
  await db.query(`update horsegpt.invite_links set expires_at = now() - interval '1 day' where id = $1`, [inv.id]);
  await as("anon", null);
  const ex = await one(`select * from horsegpt.invite_preview($1)`, [inv.code]);
  assert(ex.status === "expired" && ex.note === null && ex.inviter_name === null, "expired invite leaked data");
  await as("authenticated", a);
  const re = await one(`select * from horsegpt.invite_resend($1)`, [inv.id]);
  assert(re.code !== inv.code, "resend reused the code");
  const mine = await db.query(`select status from horsegpt.my_invites() where email = 'friend@example.test' order by created_at`);
  assert(mine.rows.map((r) => r.status).sort().join(",") === "expired,ok", JSON.stringify(mine.rows));
  await asOwner();
  assert((await one(`select note from horsegpt_lockbox.invite_contacts where invite_id = $1`, [re.id])).note === "I trained your horse", "note not copied");
  // the new one still only works for that email
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'other@example.test', $2)`,
    [randomUUID(), { invite_code: re.code, first_name: "A", last_name: "B", is_18_plus: true }], /HG_INVITE_EMAIL/);
});

await check("share link: one per member; anon open counts; server makes an email-tied invite credited to the sharer", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const code = (await one(`select horsegpt.my_share_link() c`)).c;
  assert((await one(`select horsegpt.my_share_link() c`)).c === code, "share link not stable");
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.invite_share_links`) === 0, "B sees A's share link");
  await as("anon", null);
  assert((await one(`select horsegpt.share_open($1) s`, [code])).s === "ok", "anon can't open");
  assert((await one(`select horsegpt.share_open('nope-nope-nope') s`)).s === "unknown", "unknown share code");
  await mustFail(`select * from horsegpt.service_share_invite($1, 'x@example.test')`, [code], /permission denied/);
  await mustFail(`select 1 from horsegpt.invite_share_links`, [], /permission denied/);
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.service_share_invite($1, 'x@example.test')`, [code], /permission denied/);
  await as("service_role", null);
  const r = await one(`select * from horsegpt.service_share_invite($1, 'Pal@Example.test')`, [code]);
  assert(r.status === "ok" && r.email === "pal@example.test", JSON.stringify(r));
  const again = await one(`select * from horsegpt.service_share_invite($1, 'pal@example.test')`, [code]);
  assert(again.invite_id === r.invite_id, "same email made a second invite");
  const bad = await one(`select * from horsegpt.service_share_invite($1, 'not-an-email')`, [code]);
  assert(bad.status === "bad_email", "bad email accepted");
  const mail = await one(`select * from horsegpt.service_invite_for_mail($1)`, [r.invite_id]);
  assert(mail.email === "pal@example.test" && mail.status === "ok", "mailer data wrong");
  await db.query(`select horsegpt.service_mark_invite_sent($1)`, [r.invite_id]);
  await asOwner();
  const pal = await signUp(r.invite_code, "pal@example.test");
  const acc = await one(`select invited_by from horsegpt.accounts where user_id = $1`, [pal]);
  assert(acc.invited_by === a, "sharer not credited");
  const s = await one(`select opens, invites_made from horsegpt.invite_share_links where user_id = $1`, [a]);
  assert(s.opens === 1 && s.invites_made === 1, JSON.stringify(s));
  assert(await count(`select count(*) n from horsegpt.follows where follower = $1 and target_id = $2 and source = 'inviter'`, [pal, a]) === 1, "no auto-follow of inviter");
});

await check("team invite: same one-time email-tied invite; joining adds the person to the page team", async () => {
  await asOwner();
  const owner = await member();
  const stranger = await member();
  const pid = await page(owner, "business");
  await as("authenticated", stranger);
  await mustFail(`select * from horsegpt.create_team_invite($1, 'vet@example.test', 'vet')`, [pid], /Only the page owner/);
  await as("authenticated", owner);
  await mustFail(`select * from horsegpt.create_team_invite($1, 'vet@example.test', 'boss')`, [pid], /HG_BAD_ROLE/);
  const inv = await one(`select * from horsegpt.create_team_invite($1, 'vet@example.test', 'vet')`, [pid]);
  await as("anon", null);
  assert((await one(`select team_page from horsegpt.invite_preview($1)`, [inv.code])).team_page === "Test Page", "preview lacks team page");
  await asOwner();
  const vet = await signUp(inv.code, "vet@example.test");
  const m = await one(`select role, status from horsegpt.org_members where profile_id = $1 and user_id = $2`, [pid, vet]);
  assert(m.role === "vet" && m.status === "active", JSON.stringify(m));
});

await check("admin invite list searches member numbers; downline: own tree for members, anyone's for admins", async () => {
  await asOwner();
  const top = await member();
  const mid = await member({}, top);
  const low = await member({}, mid);
  const boss = await admin();
  const midNo = (await one(`select member_no from horsegpt.accounts where user_id = $1`, [mid])).member_no;
  await as("authenticated", top);
  const d = await db.query(`select depth, user_id from horsegpt.invite_downline()`);
  assert(d.rowCount === 2 && d.rows[1].user_id === low && d.rows[1].depth === 2, JSON.stringify(d.rows));
  await mustFail(`select * from horsegpt.invite_downline($1)`, [mid], /Not allowed/);
  await mustFail(`select * from horsegpt.invite_list($1)`, [String(midNo)], /Only an admin/);
  await as("authenticated", boss);
  const l = await db.query(`select used_by, inviter_id from horsegpt.invite_list($1)`, [`#${midNo}`]);
  assert(l.rows.some((r) => r.used_by === mid) && l.rows.some((r) => r.inviter_id === mid), JSON.stringify(l.rows));
  assert((await db.query(`select * from horsegpt.invite_downline($1)`, [mid])).rowCount === 1, "admin downline wrong");
});

await check("commission events: sent / opened / account made / correction written once each; admins and server only; append-only", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  const other = await member();
  await as("authenticated", a);
  const inv = await one(`select * from horsegpt.create_invite('evt@example.test')`);
  await db.query(`select horsegpt.mark_invite_sent($1, 'email')`, [inv.id]);
  await db.query(`select horsegpt.mark_invite_sent($1, 'email')`, [inv.id]);
  await as("anon", null);
  await db.query(`select horsegpt.invite_open($1)`, [inv.code]);
  await db.query(`select horsegpt.invite_open($1)`, [inv.code]);
  await asOwner();
  const joined = await signUp(inv.code, "evt@example.test");
  await as("authenticated", boss);
  await db.query(`select horsegpt.admin_correct_inviter($1, $2, 'met at the Abilene show')`, [joined, other]);
  const ev = await db.query(`select kind, payload from horsegpt.outbound_events
    where dedupe_key in ('invite_sent:' || $1, 'invite_opened:' || $1, 'invite_accepted:' || $1)
       or (kind = 'inviter_corrected' and payload ->> 'yalls_id' = $2::text)
    order by seq`, [inv.id, joined]);
  const kinds = ev.rows.map((r) => r.kind).join(",");
  assert(kinds === "invite_sent,invite_opened,invite_accepted,inviter_corrected", kinds);
  const acc = ev.rows.find((r) => r.kind === "invite_accepted").payload;
  assert(acc.yalls_id === joined && acc.inviter_yalls_id && acc.invite_id === inv.id && acc.schema_version >= 2, JSON.stringify(acc));
  assert(!JSON.stringify(ev.rows).includes("@"), "event payload has an email");
  await mustFail(`update horsegpt.outbound_events set payload = '{}'`, [], /permission denied/);
  await mustFail(`delete from horsegpt.outbound_events`, [], /permission denied/);
  await mustFail(`select horsegpt.service_emit_billing_event('sale', 'evt_1', $1, 1000)`, [a], /permission denied/);
  await as("authenticated", a);
  assert(await count(`select count(*) n from horsegpt.outbound_events`) === 0, "member reads events");
  await as("anon", null);
  await mustFail(`select 1 from horsegpt.outbound_events`, [], /permission denied/);
  await as("service_role", null);
  assert((await one(`select horsegpt.service_emit_billing_event('sale', 'evt_123', $1, 2900) ok`, [a])).ok === true, "sale not written");
  assert((await one(`select horsegpt.service_emit_billing_event('sale', 'evt_123', $1, 2900) ok`, [a])).ok === false, "repeat webhook wrote again");
  await mustFail(`select horsegpt.service_emit_billing_event('payout', 'evt_9', $1, 1)`, [a], /Unknown billing event/);
  const batch = await db.query(`select * from horsegpt.service_outbound_batch(100)`);
  assert(batch.rowCount >= 5, `batch ${batch.rowCount}`);
  await db.query(`select horsegpt.service_outbound_result($1, true)`, [batch.rows[0].id]);
  await db.query(`select horsegpt.service_outbound_result($1, false, 'timeout')`, [batch.rows[1].id]);
  const again = await db.query(`select * from horsegpt.service_outbound_batch(100)`);
  assert(again.rowCount === 0, "retry not backed off");
  await mustFail(`update horsegpt.outbound_events set kind = 'sale' where id = $1`, [batch.rows[0].id], /permission denied|append-only/);
  await asOwner();
  await mustFail(`delete from horsegpt.outbound_events where id = $1`, [batch.rows[0].id], /append-only/);
  await mustFail(`update horsegpt.outbound_events set payload = '{}' where id = $1`, [batch.rows[0].id], /append-only/);
  const d = await one(`select delivered_at, last_error from horsegpt.outbound_events where id = $1`, [batch.rows[1].id]);
  assert(d.delivered_at === null && d.last_error === "timeout", "failure not recorded");
});

await check("reminders job: invite expiring / unopened only for senders who turned reminders on; child turning 18 tells the parent", async () => {
  await asOwner();
  const on = await member();
  const off = await member();
  await as("authenticated", on);
  await db.query(`insert into horsegpt.notification_prefs (category, in_app, email) values ('invite_reminders', true, false)`);
  const i1 = await one(`select * from horsegpt.create_invite('r1@example.test')`);
  await as("authenticated", off);
  const i2 = await one(`select * from horsegpt.create_invite('r2@example.test')`);
  const kid = await one(`select * from horsegpt.guardian_add_child('Al', 'Bo', (current_date - interval '18 years' + interval '10 days')::date, 'v1')`);
  void kid;
  await asOwner();
  await db.query(`update horsegpt.invite_links set expires_at = now() + interval '2 days', created_at = now() - interval '28 days' where id = any($1)`, [[i1.id, i2.id]]);
  await as("authenticated", on);
  await mustFail(`select horsegpt.run_daily_reminders()`, [], /permission denied/);
  await as("service_role", null);
  await db.query(`select horsegpt.run_daily_reminders()`);
  await db.query(`select horsegpt.run_daily_reminders()`);
  await asOwner();
  assert(await count(`select count(*) n from horsegpt.notifications where user_id = $1 and kind in ('invite_expiring','invite_unopened')`, [on]) === 2, "opted-in sender not reminded once per kind");
  assert(await count(`select count(*) n from horsegpt.notifications where user_id = $1 and kind like 'invite_%'`, [off]) === 0, "opted-out sender reminded");
  assert(await count(`select count(*) n from horsegpt.notifications where user_id = $1 and kind = 'child_turning_18'`, [off]) === 1, "parent not told");
});

// ---------------------------------------------------------------------------
// social: follows, mutes, connections, posts, feed
// ---------------------------------------------------------------------------
await check("follows: one tap each kind; private follows hidden from others; blocked can't follow the blocker; owner-only edits", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const c = await member();
  const pid = await page(b);
  await as("authenticated", b);
  const horse = (await one(`insert into horsegpt.animals (name) values ('Dash') returning id`)).id;
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [c]);
  await as("authenticated", a);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1), ('animal', $2)`, [b, horse]);
  await db.query(`insert into horsegpt.follows (target_kind, target_id, is_private, pinned, alerts) values ('profile', $1, true, true, true)`, [pid]);
  await mustFail(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [a], /row-level security/);
  await mustFail(`insert into horsegpt.follows (target_kind, target_id, source) values ('member', $1, 'day_one')`, [c], /permission denied/);
  await mustFail(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [b, c], /permission denied/);
  await mustFail(`update horsegpt.follows set pinned = true where target_kind = 'member'`, [], /follows_pin_pages_only/);
  await as("authenticated", c);
  assert(await count(`select count(*) n from horsegpt.follows where follower = $1`, [a]) === 2, "public follows not visible / private leaked");
  await mustFail(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [b], /row-level security/);
  await mustFail(`insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)`, [pid], /row-level security/);
  const u = await db.query(`update horsegpt.follows set is_private = true where follower = $1`, [a]);
  const d = await db.query(`delete from horsegpt.follows where follower = $1`, [a]);
  assert(u.rowCount === 0 && d.rowCount === 0, "C changed A's follows");
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.notifications where kind = 'new_follower'`) === 1, "no follow notification");
  await as("authenticated", a);
  await db.query(`delete from horsegpt.follows where target_kind = 'member'`);
  assert(await count(`select count(*) n from horsegpt.follows where follower = $1`, [a]) === 2, "unfollow failed");
  await as("anon", null);
  await mustFail(`select 1 from horsegpt.follows`, [], /permission denied/);
});

await check("posts: audience everyone / followers / team; hidden-by-block both ways; media must be own folder; 30 a day", async () => {
  await asOwner();
  const author = await member();
  const follower = await member();
  const stranger = await member();
  const teammate = await member();
  const blocked = await member();
  const pid = await page(author);
  await asOwner();
  const tno = (await one(`select member_no from horsegpt.accounts where user_id = $1`, [teammate])).member_no;
  await as("authenticated", author);
  await db.query(`select horsegpt.team_add_member($1, $2, 'staff')`, [pid, tno]);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [blocked]);
  await db.query(`insert into horsegpt.posts (body) values ('everyone post')`);
  await db.query(`insert into horsegpt.posts (body, audience) values ('followers post', 'followers')`);
  await db.query(`insert into horsegpt.posts (body, audience, team_profile_id) values ('team post', 'team', $1)`, [pid]);
  await mustFail(`insert into horsegpt.posts (body, media) values ('x', array['someone-else/a.jpg'])`, [], /row-level security/);
  await mustFail(`insert into horsegpt.posts (body, audience, team_profile_id) values ('x', 'team', gen_random_uuid())`, [], /row-level security/);
  await mustFail(`insert into horsegpt.posts (body, hidden_at) values ('x', now())`, [], /permission denied/);
  await as("authenticated", teammate);
  await db.query(`select horsegpt.team_accept($1)`, [pid]);
  const tm = (await db.query(`select body from horsegpt.posts order by body`)).rows.map((r) => r.body).join("|");
  assert(tm === "everyone post|team post", `teammate saw ${tm}`);
  await as("authenticated", follower);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [author]);
  const fo = (await db.query(`select body from horsegpt.posts order by body`)).rows.map((r) => r.body).join("|");
  assert(fo === "everyone post|followers post", `follower saw ${fo}`);
  const feed = (await db.query(`select body from horsegpt.my_feed()`)).rows.map((r) => r.body).sort().join("|");
  assert(feed === "everyone post|followers post", `feed ${feed}`);
  await as("authenticated", stranger);
  assert((await db.query(`select body from horsegpt.posts`)).rows.map((r) => r.body).join("|") === "everyone post", "stranger audience wrong");
  assert((await db.query(`select * from horsegpt.my_feed()`)).rowCount === 0, "non-follower feed not empty");
  const u = await db.query(`update horsegpt.posts set body = 'hacked'`);
  const d = await db.query(`delete from horsegpt.posts`);
  assert(u.rowCount === 0 && d.rowCount === 0, "stranger changed a post");
  await as("authenticated", blocked);
  assert(await count(`select count(*) n from horsegpt.posts`) === 0, "blocked member sees blocker's posts");
  await as("anon", null);
  await mustFail(`select 1 from horsegpt.posts`, [], /permission denied/);
  await as("authenticated", stranger);
  for (let i = 0; i < 30; i++) await db.query(`insert into horsegpt.posts (body) values ($1)`, [`p${i}`]);
  await mustFail(`insert into horsegpt.posts (body) values ('31st')`, [], /HG_RATE_LIMIT/);
});

await check("mutes hide a member's posts from the feed only; comments, reactions and tags follow post visibility", async () => {
  await asOwner();
  const author = await member();
  const reader = await member();
  const outsider = await member();
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  await as("authenticated", author);
  const post = (await one(`insert into horsegpt.posts (body, audience) values ('ride', 'followers') returning id`)).id;
  await db.query(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'member', $2)`, [post, reader]);
  await mustFail(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'member', $2)`, [post, teen], /row-level security/);
  await as("authenticated", reader);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [author]);
  await db.query(`insert into horsegpt.post_comments (post_id, body) values ($1, 'nice run')`, [post]);
  await db.query(`insert into horsegpt.post_reactions (post_id, kind) values ($1, 'congrats')`, [post]);
  await mustFail(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'member', $2)`, [post, outsider], /row-level security/);
  assert((await db.query(`select * from horsegpt.my_feed()`)).rowCount === 1, "feed missing");
  await db.query(`insert into horsegpt.mutes (target_kind, target_id) values ('member', $1)`, [author]);
  assert((await db.query(`select * from horsegpt.my_feed()`)).rowCount === 0, "muted author still in feed");
  assert(await count(`select count(*) n from horsegpt.posts`) === 1, "mute hid the post itself");
  await as("authenticated", outsider);
  assert(await count(`select count(*) n from horsegpt.mutes`) === 0, "outsider sees mutes");
  assert(await count(`select count(*) n from horsegpt.post_comments`) === 0, "outsider sees comments on a followers post");
  await mustFail(`insert into horsegpt.post_comments (post_id, body) values ($1, 'x')`, [post], /row-level security/);
  await mustFail(`insert into horsegpt.post_reactions (post_id) values ($1)`, [post], /row-level security/);
  await as("authenticated", author);
  const n = (await db.query(`select kind from horsegpt.notifications order by kind`)).rows.map((r) => r.kind).join(",");
  assert(n === "new_comment,new_follower,new_reaction", `author notifications ${n}`);
  const del = await db.query(`delete from horsegpt.post_comments where post_id = $1`, [post]);
  assert(del.rowCount === 1, "post author can't remove a comment");
  await as("authenticated", reader);
  assert(await count(`select count(*) n from horsegpt.notifications where kind = 'mentioned'`) === 1, "tag not notified");
});

await check("connections say why; day-one follows add removable follows; frozen members vanish from pages, posts and follows", async () => {
  await asOwner();
  const inviter = await member();
  const newbie = await member({}, inviter);
  const teammate = await member();
  const boss = await admin();
  const pid = await page(inviter, "business");
  await as("authenticated", inviter);
  await db.query(`insert into horsegpt.posts (body) values ('hello')`);
  await as("authenticated", newbie);
  // inviter is auto-followed at sign-up; inviter's business page comes in day-one follows via inviter's follows
  await as("authenticated", inviter);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)`, [pid]);
  await as("authenticated", newbie);
  const conns = await db.query(`select user_id, reason from horsegpt.my_connections()`);
  assert(conns.rows.some((r) => r.user_id === inviter && r.reason === "invited_you"), JSON.stringify(conns.rows));
  const added = (await one(`select horsegpt.apply_day_one_follows() n`)).n;
  assert(added >= 1, "no day-one follows");
  assert(await count(`select count(*) n from horsegpt.follows where follower = $1 and target_id = $2 and source = 'day_one'`, [newbie, pid]) === 1, "business page not suggested");
  await db.query(`delete from horsegpt.follows where source = 'day_one'`);
  void teammate;
  // freeze the inviter (as the admin area would): pages and posts vanish for members at once
  await asOwner();
  // (the status guard is owned by the admin area; bypass triggers for this one test write)
  await db.query(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.accounts set status = 'frozen' where user_id = $1`, [inviter]);
  await db.query(`set local session_replication_role = origin`);
  await as("authenticated", newbie);
  assert(await count(`select count(*) n from horsegpt.profiles where id = $1`, [pid]) === 0, "frozen owner's page visible");
  assert(await count(`select count(*) n from horsegpt.posts`) === 0, "frozen member's posts visible");
  assert((await db.query(`select * from horsegpt.my_connections()`)).rowCount === 0, "frozen member in connections");
  await as("authenticated", boss);
  assert(await count(`select count(*) n from horsegpt.profiles where id = $1`, [pid]) === 1, "admin can't see frozen member's page");
});

// ---------------------------------------------------------------------------
// direct messages (lockbox)
// ---------------------------------------------------------------------------
await check("messages: two members talk; a third can't read; block stops new messages and hides the thread; no table access", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const c = await member();
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  assert((await one(`select horsegpt.dm_open($1) t`, [b])).t === t, "second open made a new thread");
  await db.query(`select horsegpt.dm_send($1, 'hello', '[]', null)`, [t]);
  await db.query(`select horsegpt.dm_send($1, null, $2, null)`, [t, JSON.stringify([{ path: `${t}/${a}/photo.jpg`, kind: "photo" }])]);
  await mustFail(`select horsegpt.dm_send($1, 'x', $2, null)`, [t, JSON.stringify([{ path: `${t}/${b}/x.jpg`, kind: "photo" }])], /HG_BAD_ATTACHMENT/);
  await mustFail(`select 1 from horsegpt_lockbox.dm_messages`, [], /permission denied/);
  await as("authenticated", b);
  const th = await db.query(`select * from horsegpt.dm_threads()`);
  assert(th.rowCount === 1 && th.rows[0].unread === 2 && th.rows[0].other_user === a, JSON.stringify(th.rows));
  assert((await db.query(`select * from horsegpt.dm_messages($1)`, [t])).rowCount === 2, "B can't read");
  await db.query(`select horsegpt.dm_mark_read($1)`, [t]);
  assert((await one(`select unread from horsegpt.dm_threads()`)).unread === 0, "mark read failed");
  assert(await count(`select count(*) n from horsegpt.notifications where kind = 'new_message'`) === 2, "no message notification");
  await as("authenticated", c);
  assert((await db.query(`select * from horsegpt.dm_messages($1)`, [t])).rowCount === 0, "C read the thread");
  assert((await db.query(`select * from horsegpt.dm_threads()`)).rowCount === 0, "C sees thread");
  await mustFail(`select horsegpt.dm_send($1, 'intrude', '[]', null)`, [t], /Thread not found/);
  await as("authenticated", b);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [a]);
  assert((await db.query(`select * from horsegpt.dm_threads()`)).rowCount === 0, "blocker still sees the thread");
  await as("authenticated", a);
  await mustFail(`select horsegpt.dm_send($1, 'still there?', '[]', null)`, [t], /HG_DM_NOT_ALLOWED: unavailable/);
  await mustFail(`select horsegpt.dm_open($1)`, [b], /HG_DM_NOT_ALLOWED/);
  await as("anon", null);
  await mustFail(`select horsegpt.dm_open($1)`, [b], /permission denied/);
});

await check("messages youth rule: an adult can't message a teen who doesn't follow them; teen-follows-adult or same team allows it", async () => {
  await asOwner();
  const adult = await member();
  const teen = await member({ is_18_plus: false, birth_date: birthDate(16) });
  await as("authenticated", adult);
  assert((await one(`select horsegpt.dm_can_message($1) w`, [teen])).w === "youth_rule", "adult can message teen");
  await mustFail(`select horsegpt.dm_open($1)`, [teen], /youth_rule/);
  await as("authenticated", teen);
  await mustFail(`select horsegpt.dm_open($1)`, [adult], /youth_rule/);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [adult]);
  const t = (await one(`select horsegpt.dm_open($1) t`, [adult])).t;
  await as("authenticated", adult);
  await db.query(`select horsegpt.dm_send($1, 'see you at the jackpot', '[]', null)`, [t]);
});

await check("report a message, post and comment; urgent reasons go first and alert admins; admin hides and reads only the reported message", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const c = await member();
  const boss = await admin();
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  const msg = (await one(`select horsegpt.dm_send($1, 'rude words', '[]', null) id`, [t])).id;
  const post = (await one(`insert into horsegpt.posts (body) values ('spammy') returning id`)).id;
  const com = (await one(`insert into horsegpt.post_comments (post_id, body) values ($1, 'mean') returning id`, [post])).id;
  await as("authenticated", c);
  await mustFail(`select horsegpt.report_item('message', $1, 'harassment')`, [msg], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.report_item('post', $1, 'spam')`, [post]);
  await db.query(`select horsegpt.report_item('comment', $1, 'minor', 'a kid is being targeted')`, [com]);
  await as("authenticated", b);
  await db.query(`select horsegpt.report_item('message', $1, 'harassment')`, [msg]);
  await mustFail(`select * from horsegpt.admin_reported_message(gen_random_uuid())`, [], /Only an admin/);
  await as("authenticated", boss);
  const q = await db.query(`select id, target_kind, reason, target_label from horsegpt.admin_reports('open')`);
  assert(q.rows[0].reason === "minor", `urgent not first: ${JSON.stringify(q.rows.map((r) => r.reason))}`);
  assert(await count(`select count(*) n from horsegpt.notifications where kind = 'urgent_report'`) === 1, "admin not alerted");
  const mr = q.rows.find((r) => r.target_kind === "message");
  const m = await one(`select * from horsegpt.admin_reported_message($1)`, [mr.id]);
  assert(m.body === "rude words" && m.sender === a, "admin can't read reported message");
  await db.query(`select horsegpt.admin_resolve_report($1, 'hide', 'harassment')`, [mr.id]);
  await db.query(`select horsegpt.admin_resolve_report($1, 'hide')`, [q.rows.find((r) => r.target_kind === "post").id]);
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.dm_messages($1)`, [t])).rowCount === 0, "hidden message still shown to recipient");
  await as("authenticated", c);
  assert(await count(`select count(*) n from horsegpt.posts where id = $1`, [post]) === 0, "hidden post still visible");
  await as("authenticated", a);
  const own = await one(`select hidden from horsegpt.dm_messages($1)`, [t]);
  assert(own.hidden === true, "sender doesn't see own hidden message marked");
  assert(await count(`select count(*) n from horsegpt.posts where id = $1 and hidden_at is not null`, [post]) === 1, "owner can't see own hidden post");
  await mustFail(`update horsegpt.posts set hidden_at = null where id = $1`, [post], /permission denied/);
});

// ---------------------------------------------------------------------------
// notes, notifications, opt-out, export, email changes, storage
// ---------------------------------------------------------------------------
await check("private notes: only the writer reads them (lockbox)", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  await db.query(`select horsegpt.note_set('member', $1, 'Hauls on Tuesdays')`, [b]);
  assert((await one(`select note from horsegpt.note_list('member', $1)`, [b])).note === "Hauls on Tuesdays", "note not saved");
  await mustFail(`select 1 from horsegpt_lockbox.private_notes`, [], /permission denied/);
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.note_list()`)).rowCount === 0, "B reads A's notes");
  await as("authenticated", a);
  await db.query(`select horsegpt.note_set('member', $1, '')`, [b]);
  assert((await db.query(`select * from horsegpt.note_list()`)).rowCount === 0, "empty note not deleted");
  await as("anon", null);
  await mustFail(`select * from horsegpt.note_list()`, [], /permission denied/);
});

await check("notification settings by category; notifications own-only; safety can't be turned off in-app", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const prefs = await db.query(`select * from horsegpt.my_notification_prefs()`);
  assert(prefs.rowCount === 11 && prefs.rows.find((p) => p.category === "invite_reminders").in_app === false, "defaults wrong");
  await db.query(`insert into horsegpt.notification_prefs (category, in_app, email) values ('follows', false, false)`);
  await mustFail(`insert into horsegpt.notification_prefs (category, in_app, email) values ('safety', false, true)`, [], /notification_prefs_safety_in_app/);
  await as("authenticated", b);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [a]);
  await mustFail(`insert into horsegpt.notifications (user_id, category, kind, title) values ($1, 'account', 'x', 'fake')`, [a], /permission denied/);
  await mustFail(`select horsegpt.notify($1, 'account', 'x', 'fake')`, [a], /permission denied/);
  await as("authenticated", a);
  assert(await count(`select count(*) n from horsegpt.notifications`) === 0, "follow notified after turning it off");
  await as("authenticated", b);
  const t = (await one(`select horsegpt.dm_open($1) t`, [a])).t;
  await db.query(`select horsegpt.dm_send($1, 'hi', '[]', null)`, [t]);
  await as("authenticated", a);
  assert(await count(`select count(*) n from horsegpt.notifications where email_state = 'pending'`) === 1, "message email not queued");
  assert((await one(`select horsegpt.notifications_mark_read() n`)).n === 1, "mark read");
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.notifications`) === 0, "B sees A's notifications");
  assert(await count(`select count(*) n from horsegpt.notification_prefs`) === 0, "B sees A's prefs");
  await mustFail(`select * from horsegpt.service_pending_emails(10)`, [], /permission denied/);
  await as("service_role", null);
  const pe = await db.query(`select * from horsegpt.service_pending_emails(10)`);
  assert(pe.rowCount === 1 && pe.rows[0].email.endsWith("@example.test"), "server can't take pending email");
  await as("anon", null);
  await mustFail(`select 1 from horsegpt.notifications`, [], /permission denied/);
});

await check("fan alerts: followers who asked for alerts get them (server call); others don't", async () => {
  await asOwner();
  const rider = await member();
  const fan = await member();
  const quiet = await member();
  await as("authenticated", fan);
  await db.query(`insert into horsegpt.follows (target_kind, target_id, alerts) values ('member', $1, true)`, [rider]);
  await as("authenticated", quiet);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [rider]);
  await mustFail(`select horsegpt.service_notify_followers('member', $1, 'x')`, [rider], /permission denied/);
  await as("service_role", null);
  assert((await one(`select horsegpt.service_notify_followers('member', $1, 'Rider is up next', '/results/1') n`, [rider])).n === 1, "alert count");
  await as("authenticated", quiet);
  assert(await count(`select count(*) n from horsegpt.notifications where kind = 'follow_alert'`) === 0, "non-alert follower alerted");
});

await check("contact opt-out own-only; data export has own data only; login email change is logged and visible to self and admin", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const boss = await admin();
  await as("authenticated", a);
  await db.query(`insert into horsegpt.contact_optouts (all_businesses) values (true)`);
  await db.query(`insert into horsegpt.posts (body) values ('mine')`);
  const ex = (await one(`select horsegpt.my_data_export() x`)).x;
  assert(ex.account.user_id === a && ex.posts.length === 1 && ex.login_email.endsWith("@example.test"), "export wrong");
  await as("authenticated", b);
  assert(await count(`select count(*) n from horsegpt.contact_optouts`) === 0, "B sees A's opt-out");
  await mustFail(`insert into horsegpt.contact_optouts (user_id) values ($1)`, [a], /permission denied/);
  assert((await one(`select horsegpt.my_data_export() x`)).x.posts.length === 0, "B's export has A's post");
  await asOwner();
  await db.query(`update auth.users set email = 'new-address@example.test' where id = $1`, [a]);
  await as("authenticated", a);
  assert((await db.query(`select * from horsegpt.my_email_changes()`)).rows[0].new_email === "new-address@example.test", "change not logged");
  await as("authenticated", b);
  assert((await db.query(`select * from horsegpt.my_email_changes()`)).rowCount === 0, "B sees A's email change");
  await mustFail(`select * from horsegpt.admin_email_changes($1)`, [a], /Only an admin/);
  await as("authenticated", boss);
  assert((await db.query(`select * from horsegpt.admin_email_changes($1)`, [a])).rowCount === 1, "admin can't see change");
  await as("anon", null);
  await mustFail(`select horsegpt.my_data_export()`, [], /permission denied/);
});

await check("storage: post media readable only with the post; message media only by the thread's members", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const c = await member();
  await as("authenticated", a);
  await db.query(`insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [`${a}/ride.jpg`]);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('post-media', $1)`, [`${b}/x.jpg`], /row-level security/);
  await db.query(`insert into horsegpt.posts (body, media, audience) values ('ride', array[$1], 'followers')`, [`${a}/ride.jpg`]);
  const t = (await one(`select horsegpt.dm_open($1) t`, [b])).t;
  await db.query(`insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [`${t}/${a}/pic.jpg`]);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [`${t}/${b}/pic.jpg`], /row-level security/);
  await as("authenticated", b);
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'post-media'`) === 0, "non-follower sees post media");
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'dm-media'`) === 1, "thread member can't see dm media");
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [a]);
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'post-media'`) === 1, "follower can't see post media");
  await as("authenticated", c);
  assert(await count(`select count(*) n from storage.objects where bucket_id = 'dm-media'`) === 0, "outsider sees dm media");
  await mustFail(`insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [`${t}/${c}/x.jpg`], /row-level security/);
  await asOwner();
  const pub = await db.query(`select id from storage.buckets where id in ('post-media','dm-media') and public`);
  assert(pub.rowCount === 0, "a bucket is public");
});

await check("signed-out visitors get nothing new except invite_preview and share_open", async () => {
  await as("anon", null);
  for (const t of ["field_privacy", "org_members", "delegates", "follows", "mutes", "page_revisions", "page_claims", "handles",
    "setup_questions", "setup_lists", "setup_answers", "add_later", "setup_progress", "invite_share_links", "outbound_events",
    "notification_prefs", "notifications", "posts", "post_tags", "post_comments", "post_reactions", "contact_optouts"]) {
    await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  }
  for (const t of ["child_riders", "guardian_links", "consent_records", "dm_threads", "dm_members", "dm_messages", "private_notes", "email_changes"]) {
    await mustFail(`select 1 from horsegpt_lockbox.${t} limit 1`, [], /permission denied/);
  }
  for (const f of ["horsegpt.my_feed()", "horsegpt.dm_threads()", "horsegpt.my_children()", "horsegpt.my_share_link()",
    "horsegpt.setup_finish()", "horsegpt.apply_day_one_follows()", "horsegpt.my_connections()", "horsegpt.run_daily_reminders()",
    "horsegpt.service_outbound_batch(1)", "horsegpt.page_search('ab')", "horsegpt.is_connected(gen_random_uuid(), gen_random_uuid())"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
  await db.query(`select * from horsegpt.invite_preview('nothing-here')`);
  await db.query(`select horsegpt.share_open('nothing-here')`);
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
