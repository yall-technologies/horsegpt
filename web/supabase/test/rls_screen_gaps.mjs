// Screen gaps (20261216230000): row-level security and function tests, run AS the signed-in role ("authenticated"
// with a JWT subject) and as anon. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_screen_gaps.mjs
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
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function rows(sql, params = []) {
  return (await db.query(sql, params)).rows;
}
async function n(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning id, code`, [email]);
  await db.query(`insert into horsegpt_lockbox.invite_contacts (invite_id, email) values ($1, $2)`, [r.rows[0].id, email]);
  return r.rows[0].code;
}
async function member(email = `${randomUUID()}@example.test`) {
  await asOwner();
  const code = await makeInvite(email);
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Sample", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
// may vote: account 14+ days old with 10 accepted items
async function voter() {
  const id = await member();
  await db.query(`update horsegpt.accounts set created_at = now() - interval '30 days' where user_id = $1`, [id]);
  await db.query(`insert into horsegpt.record_reputation (user_id, accepted) values ($1, 10)`, [id]);
  return id;
}
async function horse(owner, visibility = "members", name = null) {
  await as("authenticated", owner);
  const r = await one(`insert into horsegpt.animals (name, visibility) values ($1, $2) returning id`,
    [name || "Sample " + randomUUID().slice(0, 6), visibility]);
  await asOwner();
  return r.id;
}
async function barn(owner) {
  await as("authenticated", owner);
  const r = await one(`insert into horsegpt.profiles (kind, slug, name, visibility) values ('farm', $1, 'Sample Barn', 'private') returning id`,
    ["barn-" + randomUUID().slice(0, 8)]);
  await asOwner();
  return r.id;
}
async function event(owner) {
  await asOwner(); // an approved producer publishes the event
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Producer', 'approved')`, [owner]);
  await as("authenticated", owner);
  const e = await one(`insert into horsegpt.events (name, slug, starts_on, status, kind) values ('Sample Jackpot', $1, '2026-11-01', 'published', 'jackpot') returning id`,
    [`ev-${randomUUID().slice(0, 8)}`]);
  const c = await one(`insert into horsegpt.classes (event_id, name, discipline, kind) values ($1, 'Open 4D', 'barrels', '4d') returning id`, [e.id]);
  await asOwner();
  return { event: e.id, cls: c.id };
}
async function result(ev, animal, money) {
  await asOwner();
  return (await one(`insert into horsegpt.results (event_id, class_id, animal_id, horse_name, place, money_cents, status)
    values ($1, $2, $3, 'Sample', 1, $4, 'official') returning id`, [ev.event, ev.cls, animal, money])).id;
}
async function tie(owner, animal, role, who, accept = true) {
  await as("authenticated", owner);
  const t = (await one(`select horsegpt.tie_add($1, $2, $3) id`, [animal, role, who])).id;
  if (accept) {
    await as("authenticated", who);
    await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  }
  await asOwner();
  return t;
}

const TABLES = ["trust_levels", "data_fix_events", "record_votes", "record_reputation", "event_claims", "ownership_changes",
  "ownership_change_lines", "animal_leases", "animal_liens", "animal_disputes", "people_history"];
const VIEWS = ["sire_stats_v", "sire_offspring_results_v"];

// ---------------------------------------------------------------------------
await check("every new table has row-level security on and forced (lockbox too)", async () => {
  await asOwner();
  const r = await rows(`select c.relname, c.relrowsecurity, c.relforcerowsecurity from pg_class c
    where (c.relnamespace = 'horsegpt'::regnamespace and c.relname = any($1))
       or (c.relnamespace = 'horsegpt_lockbox'::regnamespace and c.relname = 'tie_invites')`, [TABLES]);
  expect(r.length === TABLES.length + 1, `tables found ${r.length}`);
  for (const x of r) expect(x.relrowsecurity && x.relforcerowsecurity, `${x.relname} not forced`);
  const v = await rows(`select c.relname, c.reloptions from pg_class c where c.relnamespace = 'horsegpt'::regnamespace and c.relname = any($1)`, [VIEWS]);
  expect(v.length === 2 && v.every((x) => (x.reloptions || []).includes("security_invoker=true")), "views must be security_invoker");
});

await check("anon: no new table, view or function, except the masked email hint", async () => {
  const email = "hint.person@example.test";
  await asOwner();
  const code = await makeInvite(email);
  await as("anon", null);
  for (const t of TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  for (const t of VIEWS) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  await mustFail(`select 1 from horsegpt_lockbox.tie_invites limit 1`, [], /permission denied/);
  for (const f of ["horsegpt.upload_set_review(gen_random_uuid(), '{}')", "horsegpt.records_audit_queue()",
    "horsegpt.record_vote(gen_random_uuid(), 'agree')", "horsegpt.dm_inbox()", "horsegpt.my_reports()",
    "horsegpt.admin_find_members()", "horsegpt.ownership_change_propose(gen_random_uuid(), '[]')",
    "horsegpt.tie_add_by_name(gen_random_uuid(), 'breeder', 'X')", "horsegpt.care_note_add('feed', 'x', gen_random_uuid())",
    "horsegpt.event_claim_submit(gen_random_uuid())", "horsegpt.my_record_trust()"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
  const h = (await one(`select horsegpt.invite_email_hint($1) h`, [code])).h;
  expect(h === "h***@example.test", `masked hint, got ${h}`);
  expect(!h.includes("person"), "never the full email");
  expect((await one(`select horsegpt.invite_email_hint('nope-not-a-code-123') h`)).h === null, "unknown code: nothing");
  await asOwner();
  await db.query(`update horsegpt.invite_links set revoked_at = now() where code = $1`, [code]);
  await as("anon", null);
  expect((await one(`select horsegpt.invite_email_hint($1) h`, [code])).h === null, "revoked code: nothing");
});

await check("email hint is rate limited per IP (31st try in 10 minutes gets nothing)", async () => {
  await asOwner();
  const code = await makeInvite("limit@example.test");
  await db.query(`select set_config('request.headers', '{"x-forwarded-for": "203.0.113.77"}', true)`);
  await as("anon", null);
  for (let i = 0; i < 30; i++) await db.query(`select horsegpt.invite_email_hint($1)`, [code]);
  expect((await one(`select horsegpt.invite_email_hint($1) h`, [code])).h === null, "over the limit answers nothing");
});

// ---------------------------------------------------------------------------
await check("uploads: member review sets saved / nothing saved and the note; others can't; run date may be empty", async () => {
  const a = await member(); const b = await member();
  await as("authenticated", a);
  const up = (await one(`select upload_id from horsegpt.upload_create($1, 'application/pdf', 100, $2)`,
    [`${a}/paper.pdf`, "a".repeat(64)])).upload_id;
  await db.query(`select horsegpt.upload_set_review($1, '{"status": "nothing_saved", "note": "blurry copy", "lines": 3}')`, [up]);
  const u = await one(`select member_status, note, review ->> 'lines' lines from horsegpt.uploads where id = $1`, [up]);
  expect(u.member_status === "nothing_saved" && u.note === "blurry copy" && u.lines === "3", JSON.stringify(u));
  await mustFail(`select horsegpt.upload_set_review($1, '{"status": "maybe"}')`, [up], /HG_BAD_STATUS/);
  await db.query(`update horsegpt.uploads set note = 'typed note' where id = $1`, [up]);
  const hz = await horse(a);
  await as("authenticated", a);
  await db.query(`select horsegpt.upload_link_record($1, 'animal', $2, 'linked')`, [up, hz]);
  await as("authenticated", b);
  await mustFail(`select horsegpt.upload_set_review($1, '{"status": "saved"}')`, [up], /HG_NOT_OWNER/);
  await mustFail(`select horsegpt.upload_link_record($1, 'animal', $2, 'linked')`, [up, hz], /HG_NOT_OWNER/);
  expect((await db.query(`update horsegpt.uploads set note = 'x' where id = $1`, [up])).rowCount === 0, "b changed a's note");
  await as("authenticated", a);
  const r = await one(`insert into horsegpt.app_runs (event_name, time_seconds) values ('Sample', 15.2) returning run_on`);
  expect(r.run_on === null, "run date empty");
});

await check("care: barn-wide notes follow the barn; a note kind in every area; strangers see nothing", async () => {
  const o = await member(); const x = await member();
  const b = await barn(o);
  await asOwner();
  expect(await n(`select count(*) n from horsegpt.management_areas m where not exists
    (select 1 from horsegpt.care_record_kinds k where k.kind = 'note_' || m.code and k.area_code = m.code)`) === 0, "note kind missing");
  await as("authenticated", o);
  const id = (await one(`select horsegpt.care_note_add('barn', 'Water trough fixed', null, $1) id`, [b])).id;
  expect(await n(`select count(*) n from horsegpt.care_records where id = $1 and animal_id is null and barn_id = $2`, [id, b]) === 1, "barn note");
  await mustFail(`select horsegpt.care_note_add('barn', 'x')`, [], /HG_BAD_TARGET/);
  await as("authenticated", x);
  expect(await n(`select count(*) n from horsegpt.care_records where id = $1`, [id]) === 0, "stranger sees barn note");
  expect((await db.query(`update horsegpt.care_records set title = 'x' where id = $1`, [id])).rowCount === 0, "stranger edits");
  expect((await db.query(`delete from horsegpt.care_records where id = $1`, [id])).rowCount === 0, "stranger deletes");
  await mustFail(`select horsegpt.care_note_add('barn', 'mine now', null, $1)`, [b], /row-level security/);
});

await check("care: a 'can add records' line adds general records, not health, and can't change them", async () => {
  const o = await member(); const c = await member(); const x = await member();
  const h = await horse(o, "private");
  const t = await tie(o, h, "care", c);
  await as("authenticated", c);
  await mustFail(`select horsegpt.care_note_add('feed', 'Two flakes', $1)`, [h], /row-level security/);
  await mustFail(`select horsegpt.tie_set_can_add_records($1, true)`, [t], /HG_NOT_ALLOWED/);
  await as("authenticated", o);
  await db.query(`select horsegpt.tie_set_can_add_records($1, true)`, [t]);
  await as("authenticated", c);
  const id = (await one(`select horsegpt.care_note_add('feed', 'Two flakes', $1) id`, [h])).id;
  await mustFail(`select horsegpt.care_note_add('health', 'Temp 101', $1)`, [h], /row-level security/);
  expect((await db.query(`update horsegpt.care_records set title = 'x' where id = $1`, [id])).rowCount === 0, "adder edits");
  await as("authenticated", x);
  expect(await n(`select count(*) n from horsegpt.care_records where id = $1`, [id]) === 0, "stranger sees");
  await as("authenticated", o);
  expect(await n(`select count(*) n from horsegpt.care_records where id = $1`, [id]) === 1, "owner sees");
});

// ---------------------------------------------------------------------------
await check("ancestors by registry id or name, with trust levels members can't raise; only editors write", async () => {
  const a = await member(); const b = await member();
  const h = await horse(a);
  await as("authenticated", a);
  await db.query(`select horsegpt.animal_ancestor_set($1, 'sire.dam', null, 'Sample Granddam')`, [h]);
  await db.query(`select horsegpt.animal_ancestor_set($1, 'dam', 'AQHA-123', null, null, 'upload', 'upload:abc')`, [h]);
  await db.query(`insert into horsegpt.animal_parentage (animal_id, side, parent_name, source) values ($1, 'sire', 'Sample Sire', 'registry')`, [h]);
  const r = Object.fromEntries((await rows(`select side, trust_level from horsegpt.animal_parentage where animal_id = $1`, [h])).map((x) => [x.side, x.trust_level]));
  expect(r["sire.dam"] === 5 && r.dam === 4 && r.sire === 5, JSON.stringify(r));
  await mustFail(`select horsegpt.animal_ancestor_set($1, 'sire.cousin', null, 'X')`, [h], /HG_BAD_PATH/);
  await mustFail(`update horsegpt.animal_parentage set trust_level = 1 where animal_id = $1`, [h], /permission denied/);
  await as("authenticated", b);
  await mustFail(`select horsegpt.animal_ancestor_set($1, 'dam.dam', null, 'Mine')`, [h], /row-level security/);
});

await check("sire stats: only T1-T4 parentage and official results count; readers see only horses they may see", async () => {
  const a = await member(); const b = await member();
  const ev = await event(a);
  const f1 = await horse(a, "members"); const f2 = await horse(a, "members"); const f3 = await horse(a, "members");
  const hidden = await horse(a, "private");
  await as("authenticated", a);
  for (const f of [f1, f2, hidden]) await db.query(`select horsegpt.animal_ancestor_set($1, 'sire', 'SIRE-1', 'Sample Stud', null, 'upload', 'upload:x')`, [f]);
  await db.query(`select horsegpt.animal_ancestor_set($1, 'sire', 'SIRE-1', 'Sample Stud')`, [f3]); // T5: left out
  await result(ev, f1, 50000); await result(ev, f1, 10000); await result(ev, f3, 999999); await result(ev, hidden, 7777);
  await as("authenticated", a);
  const s = await one(`select * from horsegpt.sire_stats_v where sire_key = 'reg:SIRE-1'`);
  expect(s.offspring === 3 && s.earners === 2 && Number(s.total_money_cents) === 67777 && s.results === 3, JSON.stringify(s));
  await as("authenticated", b);
  const sb = await one(`select * from horsegpt.sire_stats_v where sire_key = 'reg:SIRE-1'`);
  // b counts only the horses and results b's own read rules allow (no private horse; results rules apply)
  const bMoney = Number((await one(`select coalesce(sum(money_cents), 0) m from horsegpt.results where animal_id = any($1)`, [[f1, f2, f3, hidden]])).m);
  const bRows = await n(`select count(*) n from horsegpt.results where animal_id = any($1)`, [[f1, f2, hidden]]);
  expect(sb.offspring === 2 && Number(sb.total_money_cents) === bMoney && bMoney <= 60000, `b sees only visible horses: ${JSON.stringify(sb)}`);
  expect(await n(`select count(*) n from horsegpt.sire_offspring_results_v where sire_key = 'reg:SIRE-1'`) === bRows, "b offspring rows");
  expect(await n(`select count(*) n from horsegpt.sire_offspring_results_v where offspring_id = $1`, [hidden]) === 0, "private horse hidden");
});

// ---------------------------------------------------------------------------
await check("claims: evidence sets T4, timeline, votes need rights, no voting on own claim or own horse, audit queue", async () => {
  const owner = await member(); const a = await member(); const v = await voter(); const fresh = await member();
  const h = await horse(owner);
  await as("authenticated", a);
  const f = (await one(`insert into horsegpt.data_fixes (target_kind, target_id, kind, field, suggested_value, label, current_value, reason, link)
    values ('animal', $1, 'fix', 'foal_year', '2019', 'Foal year', '2018', 'Papers say 2019', 'https://example.test/papers') returning id, trust_level`, [h]));
  expect(f.trust_level === 4, "link means T4");
  const plain = (await one(`insert into horsegpt.data_fixes (target_kind, target_id, kind, field, suggested_value) values ('animal', $1, 'fix', 'color', 'bay') returning trust_level`, [h]));
  expect(plain.trust_level === 5, "no proof means T5");
  await mustFail(`insert into horsegpt.data_fixes (target_kind, target_id, kind, evidence) values ('animal', $1, 'fix', array[gen_random_uuid()])`, [h], /HG_BAD_EVIDENCE/);
  await mustFail(`select horsegpt.record_vote($1, 'agree')`, [f.id], /HG_OWN_CLAIM/);
  await as("authenticated", fresh);
  await mustFail(`select horsegpt.record_vote($1, 'agree')`, [f.id], /HG_NOT_YET/);
  await mustFail(`select * from horsegpt.records_audit_queue()`, [], /HG_NOT_YET/);
  await as("authenticated", v);
  const q = await rows(`select * from horsegpt.records_audit_queue()`);
  const item = q.find((x) => x.fix_id === f.id);
  expect(item && item.label === "Foal year" && item.current_value === "2018" && item.trust_level === 4, "queue item");
  await mustFail(`select horsegpt.record_vote($1, 'disagree')`, [f.id], /HG_NOTE_NEEDED/);
  await db.query(`select horsegpt.record_vote($1, 'agree')`, [f.id]);
  expect((await rows(`select * from horsegpt.records_audit_queue()`)).find((x) => x.fix_id === f.id).agree === 1, "vote counted");
  expect(await n(`select count(*) n from horsegpt.record_votes`) === 1, "voter sees own vote only");
  // recusal: the horse's owner (with voting rights) can't vote
  await asOwner();
  await db.query(`update horsegpt.accounts set created_at = now() - interval '30 days' where user_id = $1`, [owner]);
  await db.query(`insert into horsegpt.record_reputation (user_id, accepted) values ($1, 10)`, [owner]);
  await as("authenticated", owner);
  await mustFail(`select horsegpt.record_vote($1, 'agree')`, [f.id], /HG_RECUSED/);
  expect(!(await rows(`select * from horsegpt.records_audit_queue()`)).some((x) => x.fix_id === f.id), "recused hidden from queue");
  expect(await n(`select count(*) n from horsegpt.record_votes`) === 0, "owner can't read others' votes");
  // timeline: the filer sees filed + vote; a stranger sees nothing
  await as("authenticated", a);
  const tl = (await rows(`select action from horsegpt.records_claim_timeline($1)`, [f.id])).map((x) => x.action);
  expect(tl[0] === "filed" && tl.includes("vote"), JSON.stringify(tl));
  await as("authenticated", fresh);
  expect((await rows(`select * from horsegpt.records_claim_timeline($1)`, [f.id])).length === 0, "stranger timeline");
  expect(await n(`select count(*) n from horsegpt.data_fix_events where fix_id = $1`, [f.id]) === 0, "stranger events");
  await mustFail(`update horsegpt.data_fix_events set note = 'x'`, [], /permission denied/);
  // withdraw: only the filer, only while open
  await mustFail(`select horsegpt.records_withdraw_claim($1)`, [f.id], /HG_NOT_FOUND/);
  await as("authenticated", a);
  await db.query(`select horsegpt.records_withdraw_claim($1)`, [f.id]);
  await as("authenticated", v);
  await mustFail(`select horsegpt.record_vote($1, 'agree')`, [f.id], /HG_NOT_OPEN/);
  await asOwner();
  await mustFail(`delete from horsegpt.data_fix_events`, [], /HG_APPEND_ONLY/);
});

await check("claims: decision updates reputation; one appeal within 10 days; producer answers raise to T2", async () => {
  const a = await member(); const ad = await admin(); const prod = await member(); const x = await member();
  const h = await horse(a);
  await as("authenticated", a);
  const f = (await one(`insert into horsegpt.data_fixes (target_kind, target_id, kind, reason) values ('animal', $1, 'fix', 'wrong sire') returning id`, [h])).id;
  await mustFail(`select horsegpt.records_appeal_claim($1, 'again')`, [f], /HG_NOT_DECIDED/);
  await as("authenticated", ad);
  await db.query(`select horsegpt.admin_review_fix($1, 'rejected', 'no proof')`, [f]);
  await as("authenticated", a);
  const t = await one(`select * from horsegpt.my_record_trust()`);
  expect(t.rejected === 1 && t.rights_level === 1 && t.rights_name === "New", JSON.stringify(t));
  await as("authenticated", x);
  await mustFail(`select horsegpt.records_appeal_claim($1, 'me too')`, [f], /HG_NOT_ALLOWED/);
  await as("authenticated", a);
  const ap = (await one(`select horsegpt.records_appeal_claim($1, 'new papers found', 'https://example.test/p') id`, [f])).id;
  expect((await one(`select appeal_of, trust_level from horsegpt.data_fixes where id = $1`, [ap])).appeal_of === f, "appeal linked");
  await mustFail(`select horsegpt.records_appeal_claim($1, 'twice')`, [f], /HG_ONE_APPEAL/);
  expect((await rows(`select action from horsegpt.records_claim_timeline($1)`, [f])).map((r) => r.action).includes("appealed"), "timeline shows appeal");
  // too late
  await as("authenticated", a);
  const late = (await one(`insert into horsegpt.data_fixes (target_kind, target_id, kind) values ('animal', $1, 'fix') returning id`, [h])).id;
  await asOwner();
  await db.query(`update horsegpt.data_fixes set status = 'accepted', reviewed_at = now() - interval '11 days' where id = $1`, [late]);
  await as("authenticated", a);
  await mustFail(`select horsegpt.records_appeal_claim($1, 'late')`, [late], /HG_TOO_LATE/);
  expect((await one(`select * from horsegpt.my_record_trust()`)).accepted === 1, "accepted counted");
  // producer
  const ev = await event(prod);
  const r = await result(ev, h, 1000);
  await as("authenticated", a);
  const pf = (await one(`insert into horsegpt.data_fixes (target_kind, target_id, kind, field) values ('result', $1, 'wrong_result', 'place') returning id`, [r])).id;
  await as("authenticated", x);
  await mustFail(`select horsegpt.records_producer_respond($1, 'agree')`, [pf], /HG_NOT_PRODUCER/);
  await as("authenticated", prod);
  await db.query(`select horsegpt.records_producer_respond($1, 'agree', 'Our sheet had a typo')`, [pf]);
  await as("authenticated", a);
  const p = await one(`select trust_level, producer_answer from horsegpt.data_fixes where id = $1`, [pf]);
  expect(p.trust_level === 2 && p.producer_answer === "agree", JSON.stringify(p));
});

await check("event claims: a producer asks; admin approves into the show office; others can't see the request", async () => {
  const owner = await member(); const p = await member(); const x = await member(); const ad = await admin();
  const ev = await event(owner);
  await as("authenticated", p);
  const c = (await one(`select horsegpt.event_claim_submit($1, 'producer', 'https://example.test/flyer') id`, [ev.event])).id;
  await mustFail(`select horsegpt.event_claim_submit($1, 'producer')`, [ev.event], /duplicate key|unique/);
  await mustFail(`select horsegpt.admin_decide_event_claim($1, true)`, [c], /Only an admin/);
  await as("authenticated", x);
  expect(await n(`select count(*) n from horsegpt.event_claims where id = $1`, [c]) === 0, "stranger sees claim");
  await as("authenticated", owner);
  expect(await n(`select count(*) n from horsegpt.event_claims where id = $1`, [c]) === 1, "event owner sees claim");
  await as("authenticated", ad);
  await db.query(`select horsegpt.admin_decide_event_claim($1, true, 'checked')`, [c]);
  await as("authenticated", p);
  expect((await one(`select horsegpt.can_run_event($1) ok`, [ev.event])).ok === true, "claimer now runs the event");
});

// ---------------------------------------------------------------------------
await check("people: name lines for non-members; hand-over by email when they join; name lines grant nothing", async () => {
  const o = await member();
  const h = await horse(o, "private");
  const email = `breeder-${randomUUID().slice(0, 6)}@example.test`;
  await as("authenticated", o);
  const t = (await one(`select horsegpt.tie_add_by_name($1, 'breeder', 'Sample Breeder', $2) id`, [h, email])).id;
  expect((await one(`select party_name, party_user_id from horsegpt.animal_ties where id = $1`, [t])).party_name === "Sample Breeder", "name line");
  await mustFail(`select horsegpt.tie_add_by_name($1, 'breeder', 'Another', null, 50)`, [h], /HG_BAD_SHARE/);
  const nb = await member(email);
  await as("authenticated", nb);
  expect(await n(`select count(*) n from horsegpt.animals where id = $1`, [h]) === 0, "joined person can't see the private horse yet");
  expect((await one(`select horsegpt.ties_claim_by_email() n`)).n === 1, "one line handed over");
  expect((await one(`select horsegpt.ties_claim_by_email() n`)).n === 0, "only once");
  await db.query(`select horsegpt.tie_respond($1, true)`, [t]);
  const row = await one(`select party_user_id, party_name, status from horsegpt.animal_ties where id = $1`, [t]);
  expect(row.party_user_id === nb && row.party_name === null && row.status === "active", JSON.stringify(row));
  const x = await member();
  await as("authenticated", x);
  await mustFail(`select horsegpt.tie_add_by_name($1, 'vet', 'Sample Vet')`, [h], /HG_NOT_ALLOWED/);
});

await check("people: vet/care/staff/client roles, primary contact, access requests with a note, history", async () => {
  const o = await member(); const v = await member(); const c = await member(); const x = await member();
  const h = await horse(o, "members");
  const tv = await tie(o, h, "vet", v);
  await as("authenticated", o);
  for (const role of ["care", "staff", "client"]) await db.query(`select horsegpt.tie_add($1, $2, $3)`, [h, role, x]);
  await db.query(`select horsegpt.people_make_primary($1)`, [tv]);
  expect((await one(`select is_primary from horsegpt.animal_ties where id = $1`, [tv])).is_primary, "primary");
  await as("authenticated", c);
  await mustFail(`select horsegpt.people_make_primary($1)`, [tv], /HG_NOT_ALLOWED/);
  const req = (await one(`select horsegpt.page_access_request($1, 'rider', 'I ride him on weekends') id`, [h])).id;
  const r = await one(`select status, request_note, permission from horsegpt.animal_ties where id = $1`, [req]);
  expect(r.status === "pending" && r.request_note === "I ride him on weekends" && r.permission === "view", JSON.stringify(r));
  await as("authenticated", o);
  expect(await n(`select count(*) n from horsegpt.people_history where animal_id = $1 and action = 'primary_changed'`, [h]) === 1, "history");
  expect(await n(`select count(*) n from horsegpt.people_history where animal_id = $1`, [h]) >= 5, "history rows");
  await mustFail(`delete from horsegpt.people_history where animal_id = $1`, [h], /permission denied/);
  await as("authenticated", x);
  expect(await n(`select count(*) n from horsegpt.people_history where animal_id = $1 and actor <> $2`, [h, x]) === 0, "stranger reads history");
});

await check("ownership: shares add to 100; all say yes; 7-day cool-down; owner only", async () => {
  const o = await member(); const b = await member(); const x = await member();
  const h = await horse(o);
  await as("authenticated", o);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: o, share_pct: 60 }, { user_id: b, share_pct: 30 }])], /HG_SHARES_100/);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: b, share_pct: 100 }])], /HG_OWNER_STAYS/);
  const ch = (await one(`select horsegpt.ownership_change_propose($1, $2) id`, [h, JSON.stringify([{ user_id: o, share_pct: 60 }, { user_id: b, share_pct: 40 }])])).id;
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: o, share_pct: 100 }])], /duplicate key|unique/);
  await as("authenticated", x);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: x, share_pct: 100 }])], /HG_OWNER_ONLY/);
  await mustFail(`select horsegpt.ownership_change_answer($1, true)`, [ch], /HG_NOT_PENDING/);
  expect(await n(`select count(*) n from horsegpt.ownership_changes where id = $1`, [ch]) === 0, "stranger sees change");
  expect(await n(`select count(*) n from horsegpt.ownership_change_lines where change_id = $1`, [ch]) === 0, "stranger sees lines");
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.ownership_change_lines where change_id = $1`, [ch]) === 2, "party sees lines");
  expect((await one(`select horsegpt.ownership_change_answer($1, true) s`, [ch])).s === "done", "done");
  const shares = Object.fromEntries((await rows(`select party_user_id, role, share_pct from horsegpt.animal_ties where animal_id = $1 and status = 'active'`, [h]))
    .map((t) => [t.party_user_id, `${t.role}:${Number(t.share_pct)}`]));
  expect(shares[o] === "owner:60" && shares[b] === "co_owner:40", JSON.stringify(shares));
  await as("authenticated", o);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: o, joint_no_split: true }, { user_id: b, joint_no_split: true }])], /HG_COOL_DOWN/);
});

await check("dispute freezes the horse's people; lien blocks a sale; leases add a lessee line", async () => {
  const o = await member(); const b = await member(); const l = await member(); const x = await member(); const ad = await admin();
  const h = await horse(o);
  await tie(o, h, "trainer", b);
  await as("authenticated", x);
  await mustFail(`select horsegpt.people_dispute_open($1, 'not mine')`, [h], /HG_NOT_ALLOWED/);
  await as("authenticated", b);
  const d = (await one(`select horsegpt.people_dispute_open($1, 'Ownership is wrong') id`, [h])).id;
  await as("authenticated", o);
  await mustFail(`select horsegpt.tie_add_by_name($1, 'breeder', 'Sample')`, [h], /HG_FROZEN/);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2)`, [h, JSON.stringify([{ user_id: o, share_pct: 100 }])], /HG_FROZEN/);
  await mustFail(`select horsegpt.admin_dispute_settle($1, 'staff')`, [d], /Only an admin/);
  await as("authenticated", ad);
  await db.query(`select horsegpt.admin_dispute_settle($1, 'staff')`, [d]);
  await as("authenticated", o);
  await db.query(`select horsegpt.tie_add_by_name($1, 'breeder', 'Sample')`, [h]);
  await db.query(`insert into horsegpt.animal_liens (animal_id, holder_name, amount_cents) values ($1, 'Sample Boarding', 50000)`, [h]);
  await mustFail(`select horsegpt.ownership_change_propose($1, $2, 'sale')`, [h, JSON.stringify([{ user_id: o, share_pct: 50 }, { user_id: b, share_pct: 50 }])], /HG_LIEN/);
  await as("authenticated", x);
  expect(await n(`select count(*) n from horsegpt.animal_liens where animal_id = $1`, [h]) === 0, "stranger sees lien");
  await mustFail(`insert into horsegpt.animal_liens (animal_id, holder_name) values ($1, 'Fake')`, [h], /row-level security/);
  // lease
  await as("authenticated", o);
  const lease = (await one(`select horsegpt.lease_offer($1, $2, null, 'show', current_date, null, 'NBHA') id`, [h, l])).id;
  await as("authenticated", x);
  await mustFail(`select horsegpt.lease_respond($1, true)`, [lease], /HG_NOT_PENDING/);
  expect(await n(`select count(*) n from horsegpt.animal_leases where id = $1`, [lease]) === 0, "stranger sees lease");
  await as("authenticated", l);
  expect((await one(`select horsegpt.lease_respond($1, true) s`, [lease])).s === "active", "accepted");
  expect(await n(`select count(*) n from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2 and role = 'lessee' and status = 'active'`, [h, l]) === 1, "lessee line");
  await db.query(`select horsegpt.lease_end($1)`, [lease]);
  expect(await n(`select count(*) n from horsegpt.animal_ties where animal_id = $1 and party_user_id = $2 and status = 'active'`, [h, l]) === 0, "line ended");
});

// ---------------------------------------------------------------------------
await check("messages: first message from a stranger lands in Requests; accept moves it; last_from_me and read receipts", async () => {
  const a = await member(); const b = await member(); const x = await member();
  await as("authenticated", a);
  const t = (await one(`select horsegpt.dm_open($1) id`, [b])).id;
  await db.query(`select horsegpt.dm_send($1, 'Hi, is your mare for sale?')`, [t]);
  const mine = (await rows(`select * from horsegpt.dm_inbox()`)).find((r) => r.thread_id === t);
  expect(mine && mine.last_from_me === true && mine.other_read_at === null, JSON.stringify(mine));
  await as("authenticated", b);
  expect(!(await rows(`select * from horsegpt.dm_inbox()`)).some((r) => r.thread_id === t), "not in b's main inbox");
  expect((await rows(`select * from horsegpt.dm_requests()`)).some((r) => r.thread_id === t), "in b's requests");
  await as("authenticated", x);
  await mustFail(`select horsegpt.dm_answer_request($1, true)`, [t], /HG_NOT_FOUND/);
  expect((await one(`select horsegpt.dm_thread_seen($1) s`, [t])).s === null, "stranger read receipt");
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_answer_request($1, true)`, [t]);
  await db.query(`select horsegpt.dm_mark_read($1)`, [t]);
  const binbox = (await rows(`select * from horsegpt.dm_inbox()`)).find((r) => r.thread_id === t);
  expect(binbox && binbox.last_from_me === false && binbox.state === "accepted", "b main inbox");
  await as("authenticated", a);
  expect((await one(`select horsegpt.dm_thread_seen($1) s`, [t])).s !== null, "a sees b read it");
  expect((await rows(`select * from horsegpt.dm_inbox()`)).find((r) => r.thread_id === t).other_read_at !== null, "inbox read receipt");
  // someone b follows goes straight to the inbox
  const c = await member();
  await as("authenticated", b);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [c]);
  await as("authenticated", c);
  const t2 = (await one(`select horsegpt.dm_open($1) id`, [b])).id;
  await as("authenticated", b);
  expect((await rows(`select * from horsegpt.dm_inbox()`)).some((r) => r.thread_id === t2), "followed sender in main inbox");
});

await check("posts: only-me audience, helpful / well-done reactions, event tags", async () => {
  const a = await member(); const b = await member();
  const ev = await event(a);
  await as("authenticated", a);
  const p = (await one(`insert into horsegpt.posts (body, audience) values ('Just for me', 'only_me') returning id`)).id;
  const pub = (await one(`insert into horsegpt.posts (body) values ('Great run today') returning id`)).id;
  await db.query(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'event', $2)`, [pub, ev.event]);
  await mustFail(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'event', gen_random_uuid())`, [pub], /row-level security/);
  expect(await n(`select count(*) n from horsegpt.posts where id = $1`, [p]) === 1, "author sees own only-me post");
  await as("authenticated", b);
  expect(await n(`select count(*) n from horsegpt.posts where id = $1`, [p]) === 0, "b sees only-me post");
  await mustFail(`insert into horsegpt.post_reactions (post_id, kind) values ($1, 'helpful')`, [p], /row-level security/);
  await db.query(`insert into horsegpt.post_reactions (post_id, kind) values ($1, 'well_done')`, [pub]);
  await db.query(`update horsegpt.post_reactions set kind = 'helpful' where post_id = $1`, [pub]);
  await mustFail(`update horsegpt.post_reactions set kind = 'nope' where post_id = $1`, [pub], /check constraint/);
  expect(await n(`select count(*) n from horsegpt.post_tags where post_id = $1 and tag_kind = 'event'`, [pub]) === 1, "event tag visible");
});

// ---------------------------------------------------------------------------
await check("support: chat topic, my reports, admin ticket status, admin member search with paging and invite counts", async () => {
  const a = await member(); const b = await member(); const ad = await admin();
  await as("authenticated", a);
  const tk = (await one(`select * from horsegpt.support_ticket_create('chat', 'Chat answer was wrong', 'It said the wrong sire')`)).id;
  const h = await horse(b);
  await as("authenticated", a);
  await db.query(`select horsegpt.report_item('animal', $1, 'fake')`, [h]);
  expect((await rows(`select * from horsegpt.my_reports()`)).length === 1, "my report");
  await mustFail(`select horsegpt.admin_set_ticket_status($1, 'closed')`, [tk], /Only an admin/);
  await mustFail(`select * from horsegpt.admin_find_members('a')`, [], /Only an admin/);
  await as("authenticated", b);
  expect((await rows(`select * from horsegpt.my_reports()`)).length === 0, "b sees a's report");
  await as("authenticated", ad);
  await db.query(`select horsegpt.admin_set_ticket_status($1, 'waiting', 'Asked the member for a screenshot')`, [tk]);
  await asOwner();
  const t = await one(`select status, (select count(*)::int from horsegpt.support_messages m where m.ticket_id = $1 and m.internal) internal
    from horsegpt.support_tickets where id = $1`, [tk]);
  expect(t.status === "waiting" && t.internal === 1, JSON.stringify(t));
  await db.query(`select set_config('horsegpt.allow_inviter_change', 'on', true), set_config('horsegpt.allow_status_change', 'on', true)`);
  await db.query(`update horsegpt.accounts set invited_by = $1, status = 'frozen' where user_id = $2`, [a, b]);
  await as("authenticated", ad);
  const fr = await rows(`select * from horsegpt.admin_find_members(null, 'frozen', 50, 0)`);
  expect(fr.length === 1 && fr[0].user_id === b && fr[0].invited_by === a && fr[0].invited_by_name === "Sample Rider"
    && fr[0].reports_against === 1 && Number(fr[0].total_count) === 1, JSON.stringify(fr));
  const p1 = await rows(`select * from horsegpt.admin_find_members(null, null, 2, 0)`);
  const p2 = await rows(`select * from horsegpt.admin_find_members(null, null, 2, 2)`);
  expect(p1.length === 2 && p2.length >= 1 && p1[0].user_id !== p2[0].user_id && Number(p1[0].total_count) >= 3, "paging");
  expect((await rows(`select * from horsegpt.admin_find_members('x')`)) !== null, "one-argument call still works");
  await mustFail(`select * from horsegpt.admin_find_members(null, 'gone')`, [], /Unknown status/);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
if (failures.length) process.exit(1);
