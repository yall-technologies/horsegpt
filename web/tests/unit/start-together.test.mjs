import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startTogether } from "../../src/features/chat-ai/domain/start-together.ts";

const later = (value) => { let done; const p = new Promise((r) => { done = () => r(value); }); return { p, done }; };

test("every read starts before any of them has answered", async () => {
  const seen = [], a = later("a"), b = later("b");
  const got = startTogether({ a: () => { seen.push("a"); return a.p; }, b: () => { seen.push("b"); return b.p; } });
  assert.deepEqual(seen, ["a", "b"]);
  b.done(); assert.equal(await got.b, "b"); // the quick one doesn't wait for the slow one
  a.done(); assert.equal(await got.a, "a");
});

test("a failed read reaches whoever waits for it, and nobody else", async () => {
  const loud = [], hear = (e) => loud.push(e);
  process.on("unhandledRejection", hear);
  const got = startTogether({ bad: async () => { throw new Error("no answer"); }, good: async () => 1 });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(await got.good, 1);
  await assert.rejects(got.bad, /no answer/);
  startTogether({ alone: async () => { throw new Error("never read"); } });
  await new Promise((r) => setTimeout(r, 5));
  process.off("unhandledRejection", hear);
  assert.deepEqual(loud, []);
});

test("no lookup starts before the sign-in, stop, monthly cap and quota checks, in that order", () => {
  const route = readFileSync(new URL("../../src/features/chat-ai/services/chat-route.ts", import.meta.url), "utf8");
  const at = (words) => { const i = route.indexOf(words); assert.ok(i > 0, words); return i; };
  const order = ["await getMe()", "Sign in to chat.", "safeParse(", "(await getSwitches()).stopAi", "(await monthlyCap()).paused",
    'await rpc("chat_quota")', "quotaBlock(quota)", "const early =", 'rpc("chat_messages"', "Chat not found.", 'p_role: "user"', "saveBlock(saveErr.message)", "if (check.reply)", "new ReadableStream"].map(at);
  assert.deepEqual(order, [...order].sort((x, y) => x - y));
});
