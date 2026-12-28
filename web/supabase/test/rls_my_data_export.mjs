// My data: the download holds what the four apps keep about a member (20261225130400), and nothing of another member's.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_data_export.mjs
import { readdirSync, readFileSync } from "node:fs";
import { as, asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { assert, member, one } from "./harness/profiles_social-helpers.mjs";

const mine = async (who) => { await as("authenticated", who); return (await one(`select horsegpt.my_data_export() x`)).x; };
// Kept once for everybody, not for a member.
const NOT_A_MEMBERS = ["result_questions", "standing_days", "email_start", "health_lists", "msg_beat", "msg_later_timer", "job_watch", "biz_terms"];
// Left out on purpose: copies of deleted messages and which chats a child left, kept for a linked parent and for reports.
const NOT_SHOWN = ["msg_removed", "minor_chats_left"];
// Not in the directory's own list yet: page views, paid sponsors, reports on a review, and which businesses a quote request went to.
const DIRECTORY_LEAVES = ["biz_counts", "biz_sponsors", "biz_review_flags", "biz_ask_pros"];
// Barn Manager: gate codes and who looked at them, PIN fingerprints, wrong PIN tries, and the marks that keep late work from counting twice.
const BARN_LEAVES = ["barn_pin_codes", "barn_code_looks", "barn_staff_pins", "barn_kiosk_misses", "barn_late_sends"];
// Events and Entries: notices sent, public lists of sources and arenas, staff decisions, what the AI read about, and video partners with their sales.
const EVENTS_LEAVES = ["event_notices", "event_sources", "event_venues", "event_not_same", "event_finds", "event_find_turns", "video_partners", "video_partner_sales"];
// Producer Office: lists kept for everybody, and a show's own records (its draws, shares, sponsor spots and offers).
const PRODUCER_LEAVES = ["payout_rules", "event_templates", "class_payees", "class_draws", "sponsor_slots", "sponsor_offers"];
// Video: run patterns, picture readers and event film sources, kept for everybody.
const VIDEO_LEAVES = ["video_patterns", "video_models", "video_event_sources"];
const APPS = [["20261225100000", "20261225139999"], ["20261226160000", "20261226190000"], ["20261226200000", "20261226209000"], ["20261226214000", "20261226214900"], ["20261226215000", "20261226215900"], ["20261226220000", "20261226220900"], ["20261226235000", "20261226235900"]];

await check("every table the four apps, Horse Health, Messages, Directory, Barn Manager, Events, the Producer Office, Racing, Tools, Riding, Breeding and Video added is in the download", async () => {
  await asOwner();
  // The download page puts the directory's list beside this one (features/directory-services/data/my-data.ts).
  const { prosrc } = await one(`select string_agg(prosrc, ' ') prosrc from pg_proc where oid in ('horsegpt.my_data_export()'::regprocedure, 'horsegpt.my_directory_data()'::regprocedure, 'horsegpt.barn_my_data()'::regprocedure, 'horsegpt.events_my_data()'::regprocedure, 'horsegpt.producer_my_data()'::regprocedure, 'horsegpt.racing_my_data()'::regprocedure, 'horsegpt.tools_my_data()'::regprocedure, 'horsegpt.riding_my_data()'::regprocedure, 'horsegpt.breeding_my_data()'::regprocedure, 'horsegpt.video_my_data()'::regprocedure)`);
  const dir = new URL("../migrations/", import.meta.url);
  const tables = readdirSync(dir).filter((f) => APPS.some(([from, to]) => f >= from && f < to))
    .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/create table (?:if not exists )?horsegpt\w*\.(\w+)/g)].map((m) => m[1]));
  assert(tables.length > 80, `only ${tables.length} tables looked at`);
  const left = tables.filter((t) => ![...NOT_A_MEMBERS, ...NOT_SHOWN, ...DIRECTORY_LEAVES, ...BARN_LEAVES, ...EVENTS_LEAVES, ...PRODUCER_LEAVES, ...VIDEO_LEAVES].includes(t) && !new RegExp(`\\b${t}\\b`).test(prosrc));
  assert(left.length === 0, `not in the download: ${left.join(", ")}`);
});

await check("a member gets their own rows, a horse's owner gets what others wrote on it, and a stranger gets neither", async () => {
  await asOwner();
  const [me, other, stranger] = [await member(), await member(), await member()];
  await as("authenticated", me);
  const horse = (await one(`insert into horsegpt.animals (name) values ('Sample Dusty Echo') returning id`)).id;
  await db.query(`select horsegpt.horse_tag_save($1, true, 'No penicillin', '{}', '{}')`, [horse]);
  await asOwner();
  await db.query("set local session_replication_role = replica"); // its guard writes in whoever is signed in
  await db.query(`insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title, created_by) values ($1, current_date, 'other', 'First win', $2)`, [horse, other]);
  await db.query("set local session_replication_role = origin");
  await db.query(`insert into horsegpt.horse_dna_tests (animal_id, test, created_by) values ($1, 'HYPP', $2)`, [horse, me]);
  await db.query(`insert into horsegpt.cash_requests (asker_id, payer_id, amount_cents, note, idempotency_key, expires_at) values ($1, $2, 2500, 'Hay', gen_random_uuid()::text, now() + interval '1 day')`, [me, other]);
  await db.query(`insert into horsegpt.result_votes (user_id, run_key, says) values ($1, repeat('a', 64), 'right')`, [me]);
  const x = await mine(me);
  assert(x.horse_tags.length === 1 && x.horse_dna_tests.length === 1 && x.result_votes.length === 1, "the member's own rows are missing");
  assert(x.horse_milestones.length === 1, "what someone else wrote on my horse is missing");
  assert(x.money_requests.length === 1 && x.money_requests[0].amount_cents === 2500 && !("idempotency_key" in x.money_requests[0]), "the money request is wrong");
  const theirs = await mine(other);
  assert(theirs.money_requests.length === 1 && theirs.horse_milestones.length === 1, `the other side of a request, or what I wrote on someone's horse, is missing: ${theirs.money_requests.length}, ${theirs.horse_milestones.length}`);
  assert(theirs.horse_tags.length === 0 && theirs.horse_dna_tests.length === 0, "another member's tag or test is in the download");
  const none = await mine(stranger);
  for (const k of ["money_requests", "horse_tags", "horse_milestones", "horse_dna_tests", "result_votes"]) assert(none[k].length === 0, `a stranger's download has ${k}`);
});

await check("after a sale the new owner's download has the horse, not what the last owner wrote on it or was sent about it", async () => {
  await asOwner();
  const [seller, buyer] = [await member(), await member()];
  await as("authenticated", seller);
  const horse = (await one(`insert into horsegpt.animals (name) values ('Sample Dusty Echo') returning id`)).id;
  const { token } = await one(`select horsegpt.horse_tag_save($1, true, 'Gate code is on the barn door', '{}', '{}') token`, [horse]);
  await db.query(`select horsegpt.horse_card_make($1, 'For my buyer list', '{}', '{}', 'Asking price inside', current_date + 5)`, [horse]);
  await db.query(`select horsegpt.horse_alert_post($1, 'missing', current_date, 'My back pasture', null)`, [horse]);
  await asOwner();
  await db.query(`select horsegpt.horse_tag_tell($1, 'Found by the creek', '555 0100', 'Creek road', 'sample-visitor')`, [token]);
  const before = await mine(seller);
  for (const k of ["horse_tags", "horse_tag_notes", "horse_cards", "horse_alerts"]) assert(before[k].length === 1, `the owner's own download is missing ${k}`);
  assert(before.horse_tags[0].note === "Gate code is on the barn door", "the owner's own tag note is missing");
  await asOwner();
  await db.query("set local session_replication_role = replica");
  await db.query(`update horsegpt.animals set owner_id = $2 where id = $1`, [horse, buyer]);
  await db.query(`update horsegpt.animal_ties set status = 'ended' where animal_id = $1`, [horse]);
  await db.query("set local session_replication_role = origin");
  const after = await mine(buyer);
  assert(after.horses.length === 1 && after.horse_tags.length === 1 && after.horse_tags[0].token === token, "the new owner's horse or its tag is missing");
  for (const k of ["note", "contact_ids", "vet_ids", "saved_by"]) assert(!(k in after.horse_tags[0]), `the new owner gets the last owner's ${k}`);
  for (const k of ["horse_tag_notes", "horse_cards", "horse_alerts"]) assert(after[k].length === 0, `the new owner gets the last owner's ${k}`);
  const old = await mine(seller);
  assert(old.horse_cards.length === 1 && old.horse_alerts.length === 1, "the last owner lost what they wrote");
  assert(old.horse_tag_notes.length === 0 && old.horse_tags.length === 0, "the last owner still gets the horse's tag");
  await as("authenticated", buyer);
  await db.query(`select horsegpt.horse_tag_save($1, true, 'Call me first', '{}', '{}')`, [horse]);
  await asOwner();
  await db.query(`select horsegpt.horse_tag_tell($1, 'Seen on the road', null, null, 'other-visitor')`, [token]);
  const now = await mine(buyer);
  assert(now.horse_tags[0].note === "Call me first" && now.horse_tag_notes.length === 1 && now.horse_tag_notes[0].body === "Seen on the road", "the new owner's own tag or note is missing");
});

await finish();
