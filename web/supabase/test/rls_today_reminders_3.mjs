// Today and Reminders: the AI summary. It starts off, each member sees only their own, only the server writes one, and the daily limit and the wait hold.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_today_reminders_3.mjs
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, one, world } from "./harness/barn_care-helpers.mjs";

const owned = async (work) => { await asOwner(); return work(); };
const set = (key, v) => owned(() => db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(v)]));
const start = async (u, day = "2026-12-23", lang = "en") => (await owned(() => one(`select horsegpt.day_summary_start($1, $2, $3) ok`, [u, day, lang]))).ok;
const end = (u, lines, day = "2026-12-23") => owned(() => db.query(`select horsegpt.day_summary_finish($1, $2, $3)`, [u, day, lines && JSON.stringify(lines)]));
const row = (u) => owned(() => one(`select tries, lines, lang, day::text, started_at is null idle, failed_at is not null failed from horsegpt.day_summaries where user_id = $1`, [u]));
const LINE = [{ text: "Trim comes first.", items: [] }];

await check("the switch starts off, and nothing is written while it is", async () => {
  const w = await world();
  eq((await owned(() => one(`select value #>> '{}' v from horsegpt.system_settings where key = 'daysheet_ai_summary_on'`))).v, "off", "switch");
  eq(await start(w.O.id), false, "start");
  eq(await owned(() => cnt(`select count(*) n from horsegpt.day_summaries`)), 0, "rows");
});

await check("one at a time, three a day, and a new day starts over", async () => {
  const w = await world();
  await set("daysheet_ai_summary_on", "on");
  eq([await start(w.O.id), await start(w.O.id)], [true, false], "two at once make one");
  await end(w.O.id, LINE);
  eq(await row(w.O.id), { tries: 1, lines: LINE, lang: "en", day: "2026-12-23", idle: true, failed: false }, "saved");
  eq([await start(w.O.id), (await row(w.O.id)).lines], [true, LINE], "the old one shows while the next is written");
  await end(w.O.id, LINE);
  eq(await start(w.O.id, "2026-12-23", "es"), true, "third");
  eq((await row(w.O.id)).lines, [], "another language doesn't show the old words");
  await end(w.O.id, LINE);
  eq(await start(w.O.id), false, "no fourth");
  eq([await start(w.O.id, "2026-12-24"), (await row(w.O.id)).tries, (await row(w.O.id)).lines], [true, 1, []], "next day");
});

await check("after a failure it waits before it asks again, and keeps the words it had", async () => {
  const w = await world();
  await set("daysheet_ai_summary_on", "on");
  await start(w.O.id); await end(w.O.id, LINE); await start(w.O.id); await end(w.O.id, null);
  const r = await row(w.O.id);
  eq([r.failed, r.lines, await start(w.O.id)], [true, LINE, false], "waits");
  await owned(() => db.query(`update horsegpt.day_summaries set failed_at = now() - interval '31 minutes' where user_id = $1`, [w.O.id]));
  eq(await start(w.O.id), true, "then asks again");
});

await check("a member reads only their own, and can't write one or spend tries", async () => {
  const w = await world();
  await set("daysheet_ai_summary_on", "on");
  await start(w.O.id); await end(w.O.id, LINE);
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.day_summaries`), 1, "own");
  await mustFail(`insert into horsegpt.day_summaries (user_id, day) values ('${w.O.id}', '2026-12-25')`, [], /permission denied/);
  await mustFail(`update horsegpt.day_summaries set tries = 0`, [], /permission denied/);
  await mustFail(`select horsegpt.day_summary_start('${w.O.id}', '2026-12-25', 'en')`, [], /permission denied/);
  await mustFail(`select horsegpt.day_summary_finish('${w.O.id}', '2026-12-23', '[]')`, [], /permission denied/);
  await mustFail(`select body from horsegpt.prompts where key = 'today.summary' and 1 / (select count(*) from horsegpt.prompts) > 0`, [], /division by zero/);
  const other = Object.values(w).find((x) => x?.id && x.id !== w.O.id);
  await as("authenticated", other.id);
  eq(await cnt(`select count(*) n from horsegpt.day_summaries`), 0, "someone else's");
  await as("anon", null);
  await mustFail(`select 1 from horsegpt.day_summaries`, [], /permission denied/);
});

await finish();
