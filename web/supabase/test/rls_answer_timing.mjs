// How long an answer took (ai_usage timing columns): only the server saves it, and only admins read it.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_answer_timing.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, expect, one, member, admin } from "./harness/chat_support-helpers.mjs";

const SAVE = "select horsegpt.svc_answer_timing($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ok";
const args = (conv, user, msg, from = "ai", total = 5000) => [conv, user, msg, from, total, 900, 80, 300, 200, 2, 1];
const usage = (conv, user, outcome, job = "chat:tools", ago = "1 second") =>
  db.query("insert into horsegpt.ai_usage (user_id, conversation_id, job, outcome, ms, created_at) values ($1,$2,$3,$4,100, clock_timestamp() - $5::interval)", [user, conv, job, outcome, ago]);

await check("members and visitors can't save or read answer times", async () => {
  const a = await member();
  for (const [role, id] of [["anon", null], ["authenticated", a]]) {
    await as(role, id);
    await mustFail(SAVE, args(randomUUID(), a, randomUUID()), /permission denied/);
  }
  await asOwner(); await usage(randomUUID(), a, "ok");
  await as("authenticated", a);
  expect((await db.query("select total_ms from horsegpt.ai_usage")).rowCount === 0, "a member read usage rows");
});

await check("the times go on the try that answered, every try gets the message, and other rows stay as they were", async () => {
  const a = await member(), boss = await admin(), conv = randomUUID(), msg = randomUUID();
  await asOwner();
  await usage(conv, a, "ok", "chat:tools", "1 hour"); await usage(conv, a, "failed", "chat:tools", "3 seconds"); await usage(conv, a, "backup");
  await usage(conv, a, "ok", "search:tools"); await usage(randomUUID(), a, "ok");
  await as("service_role", null);
  expect((await one(SAVE, args(conv, a, msg))).ok === true, "not saved");
  expect((await one(SAVE, args(conv, a, randomUUID()))).ok === false, "saved twice for one answer");
  await as("authenticated", boss);
  const rows = (await db.query("select outcome, job, message_id, total_ms, first_word_ms, ai_steps, lookups, tries, answered_from from horsegpt.ai_usage where user_id = $1", [a])).rows;
  expect(rows.filter((r) => r.message_id === msg).length === 2, "both tries should carry the message");
  const timed = rows.filter((r) => r.total_ms !== null);
  expect(timed.length === 1 && timed[0].outcome === "backup" && timed[0].tries === 2 && timed[0].first_word_ms === 900 && timed[0].ai_steps === 2 && timed[0].answered_from === "ai", JSON.stringify(timed));
});

await check("an answer nobody asked an AI for gets a free row of its own; a wrong value is refused", async () => {
  const a = await member(), conv = randomUUID(), msg = randomUUID();
  await as("service_role", null);
  expect((await one(SAVE, args(conv, a, msg, "saved_answer", 40))).ok === true, "not saved");
  const row = await one("select job, cost_usd::float c, input_tokens i, tries, answered_from f from horsegpt.ai_usage where message_id = $1", [msg]);
  expect(row.job === "chat:saved" && row.c === 0 && row.i === 0 && row.tries === 0 && row.f === "saved_answer", JSON.stringify(row));
  await usage(conv, a, "ok");
  await mustFail(SAVE, args(conv, a, randomUUID(), "magic"), /ai_usage_answered_from_check/);
});

await finish();
