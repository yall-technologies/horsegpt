// Deleting an account (migrations 20261226212900, 213000 and 213900): nothing a member did may stop it, and what belongs to other people stays.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_account_can_go.mjs
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one, page } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const go = async (...ids) => { await asOwner(); await db.query(`delete from auth.users where id = any($1)`, [ids]); };
// Puts rows in as they would stand after real use, past the rules about who may write them.
const saved = async (fn) => { await asOwner(); await db.query("set local session_replication_role = replica"); const r = await fn(); await db.query("set local session_replication_role = origin"); return r; };
const add = async (table, row) => (await one(`insert into ${table} (${Object.keys(row).join(", ")}) values (${Object.keys(row).map((_, i) => `$${i + 1}`).join(", ")}) returning *`, Object.values(row)));
const horse = async (owner) => { await as("authenticated", owner); return (await one(`insert into horsegpt.animals (name) values ('Sample Dusty Echo') returning id`)).id; };
const same = (got, want, why) => assert(JSON.stringify(got) === JSON.stringify(want), `${why}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
// Links that may stop a delete, or are left on purpose, each with its reason.
const OTHER_APPS = ["expenses", "client_invoices"]; // Money hands these over (20261226000400)
const OWN_WORDS = ["barn_announcements", "barn_messages", "care_invites"]; // goes with the person who wrote or sent it

await check("staff can be deleted: logs keep their lines, and what they hid or checked stays so", async () => {
  const [staff, author, farmer] = [await member(), await member(), await member()];
  const farm = await page(farmer);
  await saved(async () => {
    await db.query(`insert into horsegpt.audit_log (actor, action, target_kind, reason) values ($1, 'sample', 'member', 'why')`, [staff]);
    await db.query(`insert into horsegpt.posts (author, body, hidden_at, hidden_by) values ($1, 'Sample words', now(), $2)`, [author, staff]);
    await db.query(`update horsegpt.profiles set hidden_at = now(), hidden_by = $2, verified_at = now(), verified_by = $2 where id = $1`, [farm, staff]);
  });
  await go(staff);
  same(await rows(`select actor, reason from horsegpt.audit_log where action = 'sample'`), [{ actor: null, reason: "why" }], "the log");
  assert((await one(`select hidden_at is not null and hidden_by is null ok from horsegpt.posts where author = $1`, [author])).ok, "the post came back or lost its mark");
  assert((await one(`select hidden_at is not null and verified_at is not null and hidden_by is null and verified_by is null ok from horsegpt.profiles where id = $1`, [farm])).ok, "the page changed");
  assert(!(await one(`select current_setting('horsegpt.allow_hide', true) = 'on' or current_setting('horsegpt.account_going', true) = 'on' x`)).x, "the way past the guards was left open");
});
await check("the logs still refuse every other change, also emptying a name while the account is there", async () => {
  const staff = await member();
  await saved(() => db.query(`insert into horsegpt.audit_log (actor, action, target_kind, reason) values ($1, 'sample', 'member', 'why'), ($2, 'sample', 'member', 'gone')`, [staff, randomUUID()]));
  await mustFail(`update horsegpt.audit_log set actor = null where actor = $1`, [staff], /HG_APPEND_ONLY/);
  await mustFail(`update horsegpt.audit_log set actor = null, reason = 'other' where reason = 'gone'`, [], /HG_APPEND_ONLY/);
  await mustFail(`update horsegpt.audit_log set reason = 'other' where action = 'sample'`, [], /HG_APPEND_ONLY/);
  await mustFail(`delete from horsegpt.audit_log where action = 'sample'`, [], /HG_APPEND_ONLY/);
});
await check("a paying member can be deleted, and the sale stays on the books", async () => {
  const payer = await member();
  await saved(() => db.query(`insert into horsegpt.sale_events (kind, account_id, amount_cents, currency, occurred_at, stripe_ref) values ('sale', $1, 2000, 'usd', now(), $2)`, [payer, `s_${randomUUID()}`]));
  await go(payer);
  assert((await rows(`select 1 from horsegpt.sale_events where account_id is null and amount_cents = 2000`)).length === 1, "the sale is gone");
});
await check("somebody who signed a waiver, and the barn it was for, can both be deleted; the signed paper stays readable to the other", async () => {
  const [owner, signer, second] = [await member(), await member(), await member()];
  const barn = await page(owner);
  const paper = await saved(async () => {
    const form = await add("horsegpt.waiver_forms", { profile_id: barn, title: "Sample waiver", body: "Sample words of the waiver, long enough to sign.", created_by: owner });
    const sign = (who, name) => add("horsegpt.waiver_signatures", { form_id: form.id, profile_id: barn, signer_user_id: who, typed_name: name, title_signed: form.title, body_signed: form.body, body_sha256: "a".repeat(64) });
    const c = await add("horsegpt.client_contracts", { barn_id: barn, client_user_id: signer, kind: "boarding", title: "Sample contract", status: "signed", signed_at: new Date(), signed_name: "Sample Signer", created_by: owner });
    return { a: await sign(signer, "Sample Signer"), b: await sign(second, "Sample Second"), c };
  });
  await go(signer);
  same(await one(`select signer_user_id, typed_name from horsegpt.waiver_signatures where id = $1`, [paper.a.id]), { signer_user_id: null, typed_name: "Sample Signer" }, "the barn's copy");
  same(await one(`select client_user_id, signed_name from horsegpt.client_contracts where id = $1`, [paper.c.id]), { client_user_id: null, signed_name: "Sample Signer" }, "the barn's contract");
  await go(owner);
  await as("authenticated", second);
  same(await rows(`select typed_name, body_signed from horsegpt.waiver_signatures`), [{ typed_name: "Sample Second", body_signed: "Sample words of the waiver, long enough to sign." }], "the signer's copy");
});
await check("a course seller, their buyer and the person who invited them can all be deleted; every money line stays", async () => {
  const [seller, buyer, inviter] = [await member(), await member(), await member()];
  const line = await saved(async () => {
    const m = await add("horsegpt.learn_memberships", { member_id: buyer, creator_id: seller, monthly_cents: 1000, status: "active", stripe_session_id: `cs_${randomUUID()}` });
    const e = await add("horsegpt.creator_earnings", { creator_id: seller, buyer_id: buyer, membership_id: m.id, source_kind: "membership", entry_kind: "sale", item_title: "Sample", gross_cents: 1000, platform_fee_bps: 1000, platform_fee_cents: 100, net_cents: 900, creator_age_group: "18_plus", payout_route: "member", available_on: "2026-01-01", test_mode: true, stripe_ref: `s_${randomUUID()}` });
    const a = await add("horsegpt.learn_affiliate_earnings", { earning_id: e.id, tier: 1, affiliate_id: inviter, buyer_id: buyer, source_kind: "membership", entry_kind: "sale", platform_fee_cents: 100, pool_bps: 3333, pool_cents: 33, tier_bps: 4000, amount_cents: 13, affiliate_age_group: "18_plus", payout_route: "member", stripe_ref: `t_${randomUUID()}`, available_on: "2026-01-01", test_mode: true });
    return { m: m.id, e: e.id, a: a.id };
  });
  await go(buyer); await go(inviter); await go(seller);
  same(await one(`select member_id, creator_id from horsegpt.learn_memberships where id = $1`, [line.m]), { member_id: null, creator_id: null }, "the membership");
  same(await one(`select creator_id, net_cents from horsegpt.creator_earnings where id = $1`, [line.e]), { creator_id: null, net_cents: 900 }, "the seller's line");
  same(await one(`select affiliate_id, amount_cents from horsegpt.learn_affiliate_earnings where id = $1`, [line.a]), { affiliate_id: null, amount_cents: 13 }, "the inviter's line");
});
await check("a barn's staff, a client who pays the bills, and the owner can each be deleted; staff's records stay with the barn", async () => {
  const [owner, staff, client] = [await member(), await member(), await member()];
  const barn = await page(owner), mare = await horse(client);
  await saved(async () => {
    for (const [u, role, by] of [[staff, "manager", owner], [client, "client", staff]]) await add("horsegpt.barn_members", { barn_id: barn, user_id: u, role, invited_by: by, accepted_at: new Date() });
    await add("horsegpt.barn_horses", { barn_id: barn, animal_id: mare, client_user_id: client, billpayer_user_id: client, added_by: staff });
    await add("horsegpt.providers", { barn_id: barn, kind: "vet", name: "Sample Vet", phone: "555 0100", email: "vet@example.test", created_by: staff });
    for (const [title, visibility] of [["Shared date", "shared"], ["My own date", "private"]]) await add("horsegpt.calendar_events", { barn_id: barn, created_by: staff, area_code: "health", kind: "other", title, visibility, starts_at: new Date(), tz: "America/Denver" });
  });
  await go(staff);
  same(await rows(`select added_by, client_user_id from horsegpt.barn_horses where barn_id = $1`, [barn]), [{ added_by: owner, client_user_id: client }], "the horse at the barn");
  same(await rows(`select created_by, name, phone, email from horsegpt.providers where barn_id = $1`, [barn]), [{ created_by: owner, name: "Sample Vet", phone: "555 0100", email: "vet@example.test" }], "the barn's vet");
  same(await rows(`select title, created_by from horsegpt.calendar_events where barn_id = $1`, [barn]), [{ title: "Shared date", created_by: owner }], "the barn's dates; a private one must not pass to the owner");
  await db.query("savepoint s");
  await go(client);
  assert((await rows(`select 1 from horsegpt.barn_members where barn_id = $1`, [barn])).length === 0, "the client is still on the team");
  await db.query("rollback to savepoint s");
  await go(owner);
  assert((await rows(`select 1 from horsegpt.animals where id = $1`, [mare])).length === 1, "the client's horse went with the barn");
});
await check("shots and dates staff typed the ordinary way about a client's horse go to the horse's owner; care about no horse goes to the barn's", async () => {
  const [owner, staff, client] = [await member(), await member(), await member()];
  const barn = await page(owner), mare = await horse(client);
  await saved(async () => {
    await add("horsegpt.barn_members", { barn_id: barn, user_id: staff, role: "manager", invited_by: owner, accepted_at: new Date(), can_edit: true, can_see_health: true, all_horses: true });
    await add("horsegpt.barn_members", { barn_id: barn, user_id: client, role: "client", invited_by: owner, accepted_at: new Date() });
    await add("horsegpt.barn_horses", { barn_id: barn, animal_id: mare, client_user_id: client, added_by: owner });
  });
  await as("authenticated", staff);
  const care = (more) => add("horsegpt.care_records", { created_by: staff, area_code: "health", kind: "vet_visit", ...more });
  await care({ title: "At the barn", barn_id: barn, animal_id: mare });
  await care({ title: "Horse only", animal_id: mare });
  await care({ title: "Barn only", barn_id: barn });
  await add("horsegpt.calendar_events", { barn_id: barn, animal_id: mare, created_by: staff, area_code: "health", kind: "other", title: "Horse date", visibility: "shared", starts_at: new Date(), tz: "America/Denver" });
  await saved(() => db.query(`update horsegpt.barn_horses set ended_on = current_date where animal_id = $1`, [mare]));
  const barnReads = async () => { await as("authenticated", owner); return (await rows(`select title from horsegpt.care_records where animal_id = $1 union all select title from horsegpt.calendar_events where animal_id = $1 order by 1`, [mare])).map((r) => r.title); };
  const before = await barnReads();
  await go(staff);
  same(await rows(`select title, created_by from horsegpt.care_records where barn_id = $1 or animal_id = $2 order by title`, [barn, mare]),
    [{ title: "At the barn", created_by: client }, { title: "Barn only", created_by: owner }, { title: "Horse only", created_by: client }], "the care records");
  same(await rows(`select created_by from horsegpt.calendar_events where title = 'Horse date'`), [{ created_by: client }], "the horse's date");
  same(await barnReads(), before, "what the barn can read about a horse that left");
});
await check("what somebody wrote on another member's horse stays on the horse, and a planned cross keeps the other horse's name", async () => {
  const [owner, helper, breeder] = [await member(), await member(), await member()];
  const mare = await horse(owner);
  await saved(async () => {
    await add("horsegpt.horse_milestones", { animal_id: mare, happened_on: "2026-01-01", kind: "other", title: "Sample win", created_by: helper });
    await add("horsegpt.horse_dna_tests", { animal_id: mare, test: "HYPP", created_by: helper });
    await add("horsegpt.feed_plans", { animal_id: mare, feeding_time: "morning", created_by: helper });
    await add("horsegpt.planned_crosses", { owner_id: breeder, mare_animal_id: mare, stallion_registry_id: "Sample Stallion" });
  });
  await go(helper);
  same(await rows(`select created_by, title from horsegpt.horse_milestones where animal_id = $1`, [mare]), [{ created_by: null, title: "Sample win" }], "the milestone");
  same(await rows(`select created_by from horsegpt.horse_dna_tests where animal_id = $1`, [mare]), [{ created_by: null }], "the test");
  same(await rows(`select created_by from horsegpt.feed_plans where animal_id = $1`, [mare]), [{ created_by: owner }], "the feed plan");
  await go(owner);
  same(await rows(`select mare_animal_id, mare_registry_id from horsegpt.planned_crosses where owner_id = $1`, [breeder]), [{ mare_animal_id: null, mare_registry_id: "Sample Dusty Echo" }], "the planned cross");
});
await check("a results sheet and its review log stay, and a privacy request still says who asked", async () => {
  const [sender, reviewer] = [await member(), await member()];
  const email = (await one(`select email from auth.users where id = $1`, [sender])).email;
  await saved(async () => {
    const u = await add("horsegpt.sport_result_uploads", { submitted_by: sender, reviewed_by: reviewer, discipline_id: "vaulting", event_name: "Sample show", event_date: "2026-01-01", horse_name: "Sample Echo", source_note: "Typed from the sheet", status: "approved", trust_level: 4 });
    await add("horsegpt.sport_result_upload_log", { upload_id: u.id, actor: reviewer, action: "approved" });
    await add("horsegpt.data_requests", { user_id: sender, kind: "export" });
  });
  await go(sender); await go(reviewer);
  same(await rows(`select u.submitted_by, u.reviewed_by, u.event_name, l.actor from horsegpt.sport_result_uploads u join horsegpt.sport_result_upload_log l on l.upload_id = u.id where u.event_name = 'Sample show'`),
    [{ submitted_by: null, reviewed_by: null, event_name: "Sample show", actor: null }], "the sheet");
  same(await rows(`select user_id, requester_email from horsegpt.data_requests where requester_email = $1`, [email]), [{ user_id: null, requester_email: email }], "the request");
});
await check("the nightly job: off as before; when on, one stuck account doesn't hold up the others, and an account owed real money waits", async () => {
  const [plain, stuck, owed] = [await member(), await member(), await member()];
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_status_change', 'on', true)`);
  await db.query(`update horsegpt.accounts set status = 'closed', closed_at = now() - interval '91 days', reactivate_until = now() - interval '1 day' where user_id = any($1)`, [[plain, stuck, owed]]);
  await saved(() => db.query(`insert into horsegpt.plan_affiliate_earnings (sale_event_id, tier, affiliate_id, payee_id, entry_kind, net_cents, pool_bps, tier_bps, before_bps, amount_cents, available_on, test_mode)
    values ($1, 1, $2, $2, 'sale', 2000, 3333, 4000, 0, 267, current_date, false)`, [randomUUID(), owed]));
  await db.query(`create table public.sample_stop (user_id uuid references auth.users (id) on delete restrict)`);
  await db.query(`insert into public.sample_stop values ($1)`, [stuck]);
  const left = async () => (await rows(`select id from auth.users where id = any($1)`, [[plain, stuck, owed]])).map((r) => r.id).sort();
  assert((await one(`select horsegpt.service_purge_closed_accounts() n`)).n === 0 && (await left()).length === 3, "the job ran while it was off");
  await db.query(`update horsegpt.system_settings set value = 'true'::jsonb where key = 'delete_closed_accounts'`);
  assert((await one(`select horsegpt.service_purge_closed_accounts() n`)).n === 1, "wrong count");
  same(await left(), [stuck, owed].sort(), "who is left");
});
await check("no new table can bring the fault back: every link that refuses, hides or names who typed a barn's record is dealt with", async () => {
  await asOwner();
  const src = (await one(`select string_agg(prosrc, ' ') s from pg_proc where oid in ('horsegpt._account_going()'::regprocedure, 'horsegpt._records_stay()'::regprocedure, 'horsegpt._things_go()'::regprocedure, 'horsegpt.money_barn_handover()'::regprocedure)`)).s;
  const links = await rows(`select c.conrelid::regclass::text t, a.attname col, c.confdeltype act, exists (select 1 from pg_attribute b where b.attrelid = c.conrelid and b.attname = 'barn_id' and not b.attisdropped) barn
    from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1] where c.contype = 'f' and c.confrelid = 'auth.users'::regclass and c.conrelid::regclass::text ~ '^(horsegpt|core)'`);
  const named = (l) => new RegExp(`update ${l.t.replace(".", "\\.")} \\w+ set [^;]*\\b${l.col} =`).test(src);
  const must = links.filter((l) => ["r", "a"].includes(l.act) || l.col === "hidden_by" || (l.act === "c" && l.barn && ["created_by", "added_by", "sender_id"].includes(l.col) && ![...OTHER_APPS, ...OWN_WORDS].includes(l.t.split(".")[1])));
  assert(must.length > 25, `only ${must.length} links looked at`);
  same(must.filter((l) => !named(l)).map((l) => `${l.t}.${l.col}`), [], "links nobody unties");
});

await finish();
