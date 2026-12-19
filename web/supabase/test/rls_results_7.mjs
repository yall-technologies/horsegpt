// StatBook (Results and standings), part 7: automatic checks on member-added runs (W44, ST-113). A time under the floor
// for its event type, the same run added twice, a division that doesn't fit the class's fastest time, and money that
// doesn't fit the places each hold the run for review with the reason, and the rider is told why. The switch off means
// no automatic checks; an admin decision clears the hold; a rider can't remove an automatic check.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_results_7.mjs
import { check, db, as, asOwner, finish } from "./harness/rls-harness.mjs";
import { one, q, expect, member } from "./harness/horses_results-helpers.mjs";

const flag = (key, on) => db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]);
const run = async (who, r) => {
  await as("authenticated", who);
  const row = await one(`insert into horsegpt.app_runs (event_name, class_name, run_on, time_text, place, division, money_cents)
    values ($1, $2, '2026-11-07', $3, $4, $5, $6) returning id`, [r.event ?? "Sample Fall Barrel Race", r.cls ?? "Open", r.time, r.place ?? null, r.division ?? null, r.money ?? 0]);
  await asOwner();
  return row.id;
};
const state = async (id) => (await one(`select verification from horsegpt.app_runs where id = $1`, [id])).verification;
const reasons = async (id) => (await q(`select note from horsegpt.result_reviews where run_id = $1 and kind = 'auto'`, [id])).map((r) => r.note);

await check("a 9.1 on a barrel pattern is held for review, with the reason, and the rider is told", async () => {
  const A = await member();
  const id = await run(A, { time: "9.1" });
  expect((await state(id)) === "pending", `state ${await state(id)}`);
  const why = await reasons(id);
  expect(why.length === 1 && /faster than any barrel run/.test(why[0]), `reasons ${JSON.stringify(why)}`);
  const n = await q(`select title from horsegpt.notifications where user_id = $1 and kind = 'results_auto_check'`, [A]);
  expect(n.length === 1, `notices ${n.length}`);
  await as("authenticated", A);
  const held = await q(`select reasons from horsegpt.my_held_runs(10)`);
  expect(held.length === 1 && held[0].reasons.length === 1, `held ${JSON.stringify(held)}`);
  await db.query(`select horsegpt.unreview_run($1)`, [id]);
  await asOwner();
  expect((await reasons(id)).length === 1 && (await state(id)) === "pending", "rider removed the automatic check");
  await as("authenticated", A);
  await db.query(`select horsegpt.appeal_run($1, 'Timer read it right, sample note')`, [id]);
  await asOwner();
  expect((await q(`select 1 from horsegpt.result_reviews where run_id = $1 and kind = 'appeal'`, [id])).length === 1, "rider couldn't appeal the hold");
});

await check("a normal run passes; the same run added twice is held", async () => {
  const A = await member();
  const first = await run(A, { time: "15.320", event: "Sample Spring Jackpot" });
  expect((await state(first)) === "unverified", `first ${await state(first)}`);
  const again = await run(A, { time: "15.32", event: "Sample Spring Jackpot" });
  expect((await state(again)) === "pending" && /already added/.test((await reasons(again))[0] ?? ""), "duplicate not held");
});

await check("division and money that don't fit the class are held", async () => {
  const A = await member(), B = await member();
  await run(A, { time: "15.000", event: "Sample Division Race", place: 1, division: "1D", money: 50000 });
  const wrong = await run(B, { time: "15.900", event: "Sample Division Race", place: 2, division: "1D" });
  expect((await reasons(wrong)).some((r) => /in the 2D/.test(r)), `division ${JSON.stringify(await reasons(wrong))}`);
  const rich = await run(B, { time: "15.100", event: "Sample Division Race", place: 3, division: "1D", money: 90000 });
  expect((await reasons(rich)).some((r) => /better place/.test(r)), `pay ${JSON.stringify(await reasons(rich))}`);
  const alone = await run(B, { time: "15.200", event: "Sample Lone Race", division: "2D" });
  expect((await reasons(alone)).length === 0, "a lone run was judged against itself");
  const noPlace = await run(B, { time: "16.000", event: "Sample Other Race", money: 1000 });
  expect((await reasons(noPlace)).some((r) => /without a place/.test(r)), "money without place not held");
});

await check("switch off: no automatic checks; an admin decision clears a hold", async () => {
  const A = await member();
  await flag("results_auto_checks", false);
  const off = await run(A, { time: "9.1", event: "Sample Off Barrel Race" });
  await flag("results_auto_checks", true);
  expect((await state(off)) === "unverified" && (await reasons(off)).length === 0, "checked while off");
  const held = await run(A, { time: "9.2", event: "Sample Held Barrel Race" });
  await db.query(`insert into horsegpt.result_reviews (run_id, kind, member_id, decision) values ($1, 'decision', $2, 'verified')`, [held, A]);
  await db.query(`select horsegpt.run_review_apply($1)`, [held]);
  expect((await state(held)) === "verified", `after decision ${await state(held)}`);
});

await finish("rls_results_7");
