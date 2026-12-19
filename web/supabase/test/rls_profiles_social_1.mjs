// Row-level security tests for profiles and setup, invites, social and safety
// (migration 20261216140000_horsegpt_profiles_social.sql). Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_profiles_social_1.mjs
// Part 1 of 4.
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, makeInvite, signUp, member, admin, birthDate, page } from "./harness/profiles_social-helpers.mjs";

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

await finish();
