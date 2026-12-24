// Failed payment reminders and the come-back message (migration 20261224189000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_plan_reminders.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { expect, rows, member } from "./harness/research_memory-helpers.mjs";

const run = async () => { await asOwner(); return (await rows("select horsegpt.run_plan_reminders() n"))[0].n; };
const got = (user, kind) => rows("select * from horsegpt.notifications where user_id = $1 and kind = $2 order by created_at", [user, kind]);
const age = (user, days) => db.query("update horsegpt.notifications set created_at = created_at - make_interval(days => $2) where user_id = $1", [user, days]);
const setting = (key, value) => db.query("update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1", [key, value]);
async function plan(status, extra = {}) {
  const user = await member();
  await asOwner();
  const row = { account_id: user, beneficiary_id: user, plan_slug: "plus", status, stripe_subscription_id: `sub_${randomUUID().replaceAll("-", "")}`, ...extra };
  const keys = Object.keys(row);
  await db.query(`insert into horsegpt.subscriptions (${keys.join(", ")}) values (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, Object.values(row));
  return user;
}
const inDays = (n) => new Date(Date.now() + n * 86_400_000);

await check("a failed payment gets one reminder a run, then waits for the gap, then stops at three", async () => {
  const me = await plan("past_due", { grace_until: inDays(7) });
  expect((await run()) >= 1, "first");
  await run();
  expect((await got(me, "plan_payment_failed")).length === 1, "same day: no second one");
  for (let i = 0; i < 4; i++) { await age(me, 3); await run(); }
  const all = await got(me, "plan_payment_failed");
  expect(all.length === 3, `three in all, got ${all.length}`);
  expect(all[0].link.startsWith("/plans#pay-by-") && all[0].title.includes("Plus") && all[0].category === "account", "says which plan and where to fix it");
});
await check("a later failed payment starts a new round", async () => {
  const me = await plan("past_due", { grace_until: inDays(2) });
  await run();
  await db.query("update horsegpt.subscriptions set grace_until = $2 where account_id = $1", [me, inDays(40)]);
  await run();
  expect((await got(me, "plan_payment_failed")).length === 2, "one for each");
});
await check("no reminder when the plan is fine, already ended, or set to end", async () => {
  const ok = await plan("active");
  const over = await plan("past_due", { grace_until: inDays(-1) });
  const leaving = await plan("past_due", { grace_until: inDays(5), cancel_at_period_end: true });
  await run();
  for (const u of [ok, over, leaving]) expect((await got(u, "plan_payment_failed")).length === 0, "none");
});
await check("one come-back message a week after a plan ends, in the app only", async () => {
  const early = await plan("canceled", { canceled_at: inDays(-2) });
  const due = await plan("canceled", { canceled_at: inDays(-8) });
  const longGone = await plan("canceled", { canceled_at: inDays(-60) });
  await run();
  await run();
  const [one, ...more] = await got(due, "plan_win_back");
  expect(one && more.length === 0, "exactly one");
  expect(one.email_state === "none", "never by email");
  expect((await got(early, "plan_win_back")).length + (await got(longGone, "plan_win_back")).length === 0, "not early, not to people long gone");
});
await check("someone who came back is left alone", async () => {
  const me = await plan("canceled", { canceled_at: inDays(-8) });
  await db.query("insert into horsegpt.subscriptions (account_id, beneficiary_id, plan_slug, status, stripe_subscription_id) values ($1, $1, 'pro', 'active', 'sub_backagain1')", [me]);
  await run();
  expect((await got(me, "plan_win_back")).length === 0, "none");
});
await check("Admin settings at 0 turn both off", async () => {
  const failing = await plan("past_due", { grace_until: inDays(7) });
  const left = await plan("canceled", { canceled_at: inDays(-8) });
  await setting("failed_payment_reminders", 0);
  await setting("win_back_after_days", 0);
  expect((await run()) === 0, "nothing sent");
  expect((await got(failing, "plan_payment_failed")).length + (await got(left, "plan_win_back")).length === 0, "none");
});
await check("members can't run the job", async () => {
  await as("authenticated", await member());
  await mustFail("select horsegpt.run_plan_reminders()", [], /permission denied/);
});
await finish();
