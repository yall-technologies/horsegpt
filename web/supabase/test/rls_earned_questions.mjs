// Extra AI questions a member earns (migration 20261226212100): once per thing, capped, used only after the plan's own, private.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_earned_questions.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member } from "./harness/profiles_social-helpers.mjs";

const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const set = async (key, v) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, String(v)]); };
const mine = async (user) => { await as("authenticated", user); return one(`select * from horsegpt.my_earned_questions()`); };
const bare = async (owner) => { await asOwner(); return (await one(`insert into horsegpt.animals (name, owner_id) values ('Sample Horse', $1) returning id`, [owner])).id; };
const fill = async (user, horse, field, value) => { await as("authenticated", user); await db.query(`update horsegpt.animals set ${field} = $2 where id = $1`, [horse, value]); };
const ask = async (user, times) => { await asOwner(); for (let i = 0; i < times; i++) await db.query(`insert into horsegpt_lockbox.question_log (link_id) select link_id from horsegpt_lockbox.links where user_id = $1`, [user]); };

await check("filling in a missing fact earns one, and the same fact never earns twice", async () => {
  await asOwner();
  const a = await member(); const h = await bare(a);
  await fill(a, h, "color", "Bay");
  assert((await mine(a)).ready === 1, "first fact");
  await fill(a, h, "color", null); await fill(a, h, "color", "Gray");
  assert((await mine(a)).ready === 1, "earned again for the same fact");
});
await check("the day's most and the most held are kept, and the switch stops earning", async () => {
  await asOwner();
  const a = await member(); const h = await bare(a);
  await set("earn_questions_per_day", 2);
  for (const [f, v] of [["color", "Bay"], ["breed", "Quarter Horse"], ["sire", "Sample Sire"]]) await fill(a, h, f, v);
  assert((await mine(a)).ready === 2, "over the day's most");
  await asOwner();
  const b = await member(); const k = await bare(b);
  await db.query(`update horsegpt.feature_flags set enabled = false where key = 'earn_questions'`);
  await fill(b, k, "color", "Bay");
  assert((await mine(b)).ready === 0, "earned with the switch off");
});
await check("an earned question is used only past the plan's own, then the plan limit is back", async () => {
  await asOwner();
  const a = await member(); const h = await bare(a);
  await set("chat_per_minute_limit", 1000);
  const cap = (await one(`select horsegpt.plan_daily_cap('free') c`)).c;
  await fill(a, h, "color", "Bay");
  await ask(a, cap);
  assert((await mine(a)).ready === 1, "used before the plan's own ran out");
  await as("authenticated", a);
  assert((await one(`select horsegpt.chat_quota() q`)).q === "ok", "the earned one doesn't open the chat");
  await ask(a, 1);
  assert((await mine(a)).ready === 0, "not used up");
  assert((await one(`select horsegpt.chat_quota() q`)).q === "plan", "the plan limit is gone");
});
await check("nobody can give themselves questions or see another member's", async () => {
  await asOwner();
  const [a, b] = [await member(), await member()];
  await fill(a, await bare(a), "color", "Bay");
  assert((await mine(b)).ready === 0, "sees another member's");
  assert((await rows(`select * from horsegpt.answer_reward_credits`)).length === 0, "reads another member's rows");
  await mustFail(`insert into horsegpt.answer_reward_credits (user_id, gap_key, credits, status) values ($1, 'mine#1', 1, 'awarded')`, [b], /permission denied|row-level security/);
  await mustFail(`select horsegpt._earn_questions($1, $2, 5)`, [b, `rating:${randomUUID()}`], /permission denied/);
});
await finish();
