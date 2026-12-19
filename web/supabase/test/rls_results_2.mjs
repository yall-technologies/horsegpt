// StatBook (Results and standings), part 2: trust and games. Riders in the same drag confirm or flag a rider-added
// run (the count comes from Admin settings), admins decide and it is logged, claims and follows, sources switch off
// from the admin panel, settings refuse values outside their bounds, and no game can hold money (BET-1).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_results_2.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { one, n, expect, member, admin } from "./harness/horses_results-helpers.mjs";

const run = async (uid) => {
  await as("authenticated", uid);
  const r = await one(`insert into horsegpt.app_runs (event_name, run_on, time_seconds) values ('SAMPLE DRAG', current_date, 16.1) returning id`);
  await asOwner();
  return r.id;
};
const verification = async (id) => (await one(`select verification from horsegpt.app_runs where id = $1`, [id])).verification;
const review = (id, kind, note = null) => db.query(`select horsegpt.review_run($1, $2, $3, null, null) v`, [id, kind, note]);

await check("enough confirmations from other riders approve a rider-added run (count from Admin settings)", async () => {
  const O = await member(), A = await member(), B = await member();
  const id = await run(O);
  await as("authenticated", A);
  await review(id, "confirm");
  await asOwner();
  expect((await verification(id)) === "unverified", "one confirm approved it");
  await as("authenticated", B);
  await review(id, "confirm");
  await asOwner();
  expect((await verification(id)) === "verified", "two confirms did not approve");
});

await check("the rider can't confirm their own run; a flag needs a reason and sends it to review", async () => {
  const O = await member(), A = await member();
  const id = await run(O);
  await as("authenticated", O);
  await mustFail(`select horsegpt.review_run($1, 'confirm', null, null, null)`, [id], /HG_OWN_RUN/);
  await as("authenticated", A);
  await mustFail(`select horsegpt.review_run($1, 'flag', 'no', null, null)`, [id], /HG_REASON/);
  await review(id, "flag", "Time was 16.9 on the sheet");
  await asOwner();
  expect((await verification(id)) === "pending", "flag did not send it to review");
});

await check("admin decides a flagged run, logged; the rider appeals and it goes back to review", async () => {
  const O = await member(), A = await member(), AD = await admin();
  const id = await run(O);
  await as("authenticated", A);
  await review(id, "flag", "Wrong horse on this run");
  await as("authenticated", AD);
  await db.query(`select horsegpt.admin_decide_run($1, 'rejected', 'Checked the posted sheet')`, [id]);
  await asOwner();
  expect((await verification(id)) === "rejected", "decision not applied");
  expect(await n(`select count(*) n from horsegpt.audit_log where action = 'results.run_decision' and target_id = $1`, [id]) === 1, "not logged");
  await as("authenticated", O);
  await db.query(`select horsegpt.appeal_run($1, 'Here is the judge sheet photo')`, [id]);
  await asOwner();
  expect((await verification(id)) === "pending", "appeal did not reopen it");
});

await check("a member can't decide runs; reviews off means no member votes", async () => {
  const O = await member(), A = await member();
  const id = await run(O);
  await as("authenticated", A);
  await mustFail(`select horsegpt.admin_decide_run($1, 'verified', 'looks right')`, [id], /admin/i);
  await asOwner();
  await db.query(`update horsegpt.feature_flags set enabled = false where key = 'results_review_votes'`);
  await as("authenticated", A);
  await mustFail(`select horsegpt.review_run($1, 'confirm', null, null, null)`, [id], /HG_OFF/);
});

await check("a claim on rider records is the member's own; admin decides with a reason", async () => {
  const O = await member(), M = await member(), AD = await admin();
  await as("authenticated", O);
  const c = (await one(`select horsegpt.claim_rider_record('wpra', 'sample-ref-1', 'Sample Rider', null, $1) id`, [randomUUID()])).id;
  await as("authenticated", M);
  expect(await n(`select count(*) n from horsegpt.rider_record_claims where id = $1`, [c]) === 0, "another member read the claim");
  await as("authenticated", AD);
  await mustFail(`select horsegpt.admin_decide_record_claim($1, 'approved', 'ok')`, [c], /HG_REASON/);
  await db.query(`select horsegpt.admin_decide_record_claim($1, 'approved', 'Card number matches')`, [c]);
});

await check("follows: a member follows a horse with alert kinds from the admin list; unknown kinds refused", async () => {
  const O = await member();
  await as("authenticated", O);
  const kind = (await one(`select item_key from horsegpt.results_lists where list_key = 'alert_kinds' and enabled order by sort limit 1`)).item_key;
  await db.query(`select horsegpt.follow_target('horse', 'barrel:sample-1', 'SAMPLE HORSE', $1, false, null)`, [[kind]]);
  expect(await n(`select count(*) n from horsegpt.result_follows where target_ref = 'barrel:sample-1'`) === 1, "follow not saved");
  await mustFail(`select horsegpt.follow_target('horse', 'barrel:sample-2', 'SAMPLE', '{made_up}', false, null)`, [], /HG_BAD_VALUE/);
});

await check("a source switched off from the admin panel reads as killed, and the change is logged", async () => {
  const AD = await admin();
  await as("authenticated", AD);
  await db.query(`select horsegpt.admin_set_results_source('equine', true, true, 'Sample test pause')`);
  await as("anon", null);
  expect((await one(`select killed from horsegpt.results_sources() where results_key = 'equine'`)).killed === true, "kill not visible");
  await asOwner();
  expect(await n(`select count(*) n from horsegpt.audit_log where action = 'results.source' and target_id = 'equine'`) === 1, "not logged");
});

await check("Admin settings refuse a value outside the bounds (confirmations 1 to 20)", async () => {
  await asOwner();
  await mustFail(`update horsegpt.system_settings set value = '0'::jsonb where key = 'results_confirmations_to_approve'`, [], /./);
  await mustFail(`update horsegpt.system_settings set value = '21'::jsonb where key = 'results_confirmations_to_approve'`, [], /./);
});

await check("BET-1: no game table has a money, cents, stake or wager column", async () => {
  await asOwner();
  const bad = await n(`select count(*) n from information_schema.columns where table_schema = 'horsegpt'
    and table_name in ('fan_picks', 'fan_pick_entries', 'fan_votes', 'trivia_questions', 'trivia_answers', 'result_challenges', 'challenge_members')
    and (column_name like '%money%' or column_name like '%cents%' or column_name like '%stake%' or column_name like '%wager%' or column_name like '%odds%')`);
  expect(bad === 0, `${bad} money columns on game tables`);
});

await check("fan picks: points only, locked after the lock time, choices from the list", async () => {
  const AD = await admin(), M = await member();
  await as("authenticated", AD);
  const p = (await one(`select horsegpt.admin_open_fan_pick('SAMPLE OPEN 1D', 'barrel:sample-ev', 'Open', '{SAMPLE A,SAMPLE B,SAMPLE C}', now() + interval '1 day') id`)).id;
  await as("authenticated", M);
  await mustFail(`select horsegpt.make_fan_pick($1, 'NOT LISTED', null)`, [p], /HG_BAD_VALUE/);
  await db.query(`select horsegpt.make_fan_pick($1, 'SAMPLE B', '{SAMPLE A}')`, [p]);
  await asOwner();
  await db.query(`update horsegpt.fan_picks set locks_at = now() - interval '1 minute' where id = $1`, [p]);
  await as("authenticated", M);
  await mustFail(`select horsegpt.make_fan_pick($1, 'SAMPLE A', null)`, [p], /HG_LOCKED/);
});

await check("trivia hides the answer until the member answers, then shows it with the source", async () => {
  await asOwner();
  const t = (await one(`insert into horsegpt.trivia_questions (asked_on, question, choices, answer_index, source_ref)
    values (current_date, 'Which pattern is run in barrel racing?', '{Cloverleaf,Figure eight,Straight line}', 0, 'sample:rulebook') returning id`)).id;
  const M = await member();
  await as("authenticated", M);
  await mustFail(`select answer_index from horsegpt.trivia_questions where id = $1`, [t], /permission denied/);
  const a = await one(`select * from horsegpt.answer_trivia($1, 0)`, [t]);
  expect(a.correct === true && a.answer_index === 0 && a.source_ref === "sample:rulebook", JSON.stringify(a));
});

await finish();
