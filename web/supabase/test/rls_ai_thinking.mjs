// The thinking instruction and its settings, run AS the signed-in role. Every check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ai_thinking.mjs
import { readFileSync } from "node:fs";
import { check, db, as, finish } from "./harness/rls-harness.mjs";
import { asOwner, expect, one, member, admin } from "./harness/chat_support-helpers.mjs";

const FILE = "20261224231000_horsegpt_ai_thinking.sql";
const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const KEYS = "('chat_thinking', 'chat_thinking_words', 'chat_thinking_lookup_words')";
const count = async (table, where) => (await one(`select count(*)::int as n from horsegpt.${table} where ${where}`)).n;
const rows = async () => [await count("prompts", "key = 'chat.thinking' and active"), await count("system_settings", `key in ${KEYS}`), await count("setting_definitions", `key in ${KEYS}`)].join();

await check("one instruction and three settings, each on the Admin screen", async () => {
  await asOwner();
  expect((await rows()) === "1,3,3", `found ${await rows()}`);
  expect((await one("select value from horsegpt.system_settings where key = 'chat_thinking'")).value === false, "it starts switched on");
});
await check("running the file again adds nothing and keeps what Admin wrote", async () => {
  await asOwner();
  await db.query("update horsegpt.system_settings set value = 'true'::jsonb where key = 'chat_thinking'");
  await db.query(file(`migrations/${FILE}`));
  expect((await rows()) === "1,3,3", `found ${await rows()}`);
  expect((await one("select value from horsegpt.system_settings where key = 'chat_thinking'")).value === true, "Admin's choice was lost");
});
await check("the undo takes out these rows and no other", async () => {
  await asOwner();
  const others = async () => [await count("prompts", "key <> 'chat.thinking'"), await count("system_settings", `key not in ${KEYS}`)].join();
  const before = await others();
  await db.query(file(`undo/UNDO_${FILE}`));
  expect((await rows()) === "0,0,0", `left ${await rows()}`);
  expect((await others()) === before, "something else changed");
});
await check("an admin reads the instruction, a member doesn't", async () => {
  const a = await member(), boss = await admin();
  await as("authenticated", a);
  expect((await count("prompts", "key = 'chat.thinking'")) === 0, "a member read it");
  await as("authenticated", boss);
  expect((await count("prompts", "key = 'chat.thinking'")) === 1, "the admin can't read it");
});
await finish();
