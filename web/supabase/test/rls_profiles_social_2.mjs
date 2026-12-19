// Row-level security tests for profiles and setup, invites, social and safety
// (migration 20261216140000_horsegpt_profiles_social.sql). Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_profiles_social_2.mjs
// Part 2 of 4.
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, signUp, member, admin, page } from "./harness/profiles_social-helpers.mjs";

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

await finish();
