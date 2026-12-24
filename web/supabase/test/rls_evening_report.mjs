// The evening report: made once a day at the set hour, right counts, in every admin's bell, never saying who.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one } from "./harness/wave4-helpers.mjs";

const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const hour = async (h) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $1::jsonb where key = 'evening_report_hour'`, [JSON.stringify(h)]); };
const run = async () => { await as("service_role", null); return (await one(`select horsegpt.run_evening_report() n`)).n; };
const fresh = async () => { await asOwner(); await db.query(`delete from horsegpt.evening_reports`); };
const latest = async () => { await asOwner(); return one(`select body, status from horsegpt.evening_reports order by report_day desc limit 1`); };

await check("made once, at the hour, and it reaches the admin's bell", async () => {
  const boss = await admin();
  await fresh(); await hour(null);
  assert((await run()) === 0 && !(await latest()), "empty hour turns it off");
  await hour(0);
  assert((await run()) >= 1, "sent");
  assert((await run()) === 0, "only once a day");
  await as("authenticated", boss);
  const n = await one(`select title, link from horsegpt.notifications where user_id = $1 and kind = 'evening_report'`, [boss]);
  assert(n.link === "/admin/evening" && /joined/.test(n.title), JSON.stringify(n));
  assert((await latest()).status === "sent", "marked sent");
});

await check("today and the last 7 days are counted apart", async () => {
  await hour(0); await fresh(); await run();
  const before = (await latest()).body;
  const [now, days, old] = [await member(), await member(), await member()];
  await asOwner();
  await db.query(`update horsegpt.accounts set created_at = now() - interval '3 days' where user_id = $1`, [days]);
  await db.query(`update horsegpt.accounts set created_at = now() - interval '20 days' where user_id = $1`, [old]);
  await db.query(`insert into horsegpt.member_active_days (user_id, day) values ($1, horsegpt.app_day(now())), ($1, horsegpt.app_day(now()) - 1), ($2, horsegpt.app_day(now()) - 2)`, [now, days]);
  await db.query(`insert into horsegpt.ai_usage (user_id, input_tokens, cost_usd) values ($1, 10, 0.04)`, [now]);
  await db.query(`insert into horsegpt.ai_usage (user_id, input_tokens, cost_usd, created_at) values ($1, 10, 0.10, now() - interval '3 days')`, [days]);
  await fresh(); await run();
  const after = (await latest()).body;
  const add = (part, k) => Math.round((after[part][k] - before[part][k]) * 100) / 100;
  assert(add("today", "joined") === 1 && add("week", "joined") === 2, `joined ${JSON.stringify(after)}`);
  assert(add("today", "opened_app") === 1 && add("week", "opened_app") === 2, "a member who opened it twice counts once");
  assert(add("today", "ai_cost_cents") === 4 && add("week", "ai_cost_cents") === 14, "AI cost");
  assert(!JSON.stringify(after).includes(now), "no ids");
});

await check("members can't read reports or make one", async () => {
  await hour(0); await fresh(); await run();
  await as("authenticated", await member());
  assert((await db.query(`select 1 from horsegpt.evening_reports`)).rows.length === 0, "members see none");
  await mustFail(`select horsegpt.run_evening_report()`);
  await mustFail(`select horsegpt.report_counts(now())`);
});

await finish();
