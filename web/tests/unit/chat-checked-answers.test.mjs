// Every name and number in an answer is compared with what the AI was given, and one that isn't there is put right.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unsupported } from "../../src/core/ai/unsupported.ts";
import { checkedParts, NOT_MATCHED } from "../../src/core/ai/checked-parts.ts";
import { nothingYet } from "../../src/core/ai/written-parts.ts";

const GIVEN = JSON.stringify({ text: "SAMPLE DUSTY ECHO, foaled 2016.\nSample High Grove is the sire. Dam: Sample Cee Bee's Girl. Earned $109,702.50" });

test("names and numbers that were given pass, however they are written", () => {
  for (const said of ["**Sample Dusty Echo** (2016) is by Sample High Grove.", "Is Sample High Grove's foal out of Sample Cee Bees Girl?", "It earned $109,702.50, about $110k.", "## Three Big Made Up Words\nFeed 2 meals.\n<<follow-ups>> Who is Nobody Special?", "See [Sample High Grove](https://x.example/Some-Page/1999) [1, 22]."])
    assert.deepEqual(unsupported(said, GIVEN), [], said);
});

test("a made-up parent, amount, year or time is found, one-word names too", () => {
  assert.deepEqual(unsupported("Sire: **Chico**. Dam: **Sample Missy Baba** (1947).", GIVEN), ["Sample Missy Baba", "Chico", "1947"]);
  assert.deepEqual(unsupported("Rest 24 to 48 hours. It won $29,560.", GIVEN), ["24", "48", "$29,560"]);
});

test("a share worked out from the given numbers stands; our own source numbers prove nothing", () => {
  const sums = JSON.stringify({ low: 16.5, high: 27.5, weight: 1100, source: 106 });
  assert.deepEqual(unsupported("About 22 pounds, so between 1.5% and 2.5% of 1,100 pounds.", sums), []);
  assert.deepEqual(unsupported("Between 1.5 and 3.7% of it. Feed 106 pounds.", sums), ["3.7", "106"]);
});

test("labels, sentence starts and plain descriptions are not names", () => {
  for (const said of ["**Paternal Sire:** Sample High Grove", "**What Happens to Positions**\nThey move.", "According to the Sample High Grove page", "She is a Palomino Quarter Horse and a Futurity Reserve Champion.", "Other Notable Foals are few."]) assert.deepEqual(unsupported(said, GIVEN), [], said);
  assert.deepEqual(unsupported("He is a World Champion by Sample Wet Paint.", GIVEN), ["Sample Wet Paint"]);
});

test("a questions line in the middle hides nothing", () => {
  assert.deepEqual(unsupported("Yes.\n<<follow-ups>> Who is Nobody Special?\nIt is out of Sample Missy Baba.", GIVEN), ["Sample Missy Baba"]);
});

const step = (text, call) => [{ type: "start-step" }, { type: "text-delta", text }, ...(call ? [{ type: "tool-call", toolName: call }, { type: "tool-result", toolName: call, output: GIVEN }] : []), { type: "finish-step", finishReason: call ? "tool-calls" : "stop" }];
const pass = (...parts) => ({ fullStream: (async function* () { for (const p of parts.flat()) { if (p instanceof Error) throw p; yield p; } })(), responseMessages: Promise.resolve([{ role: "assistant", content: "said" }]) });

async function run(passes, hasTime = true, sourced = undefined) {
  const rounds = [], so = nothingYet();
  let screen = "";
  for await (const ev of checkedParts(so, { asked: [{ role: "user", content: "q" }], given: "q", lookups: ["web_search"], beside: ["open_feature"], sourced, start: (r) => { rounds.push(r); return passes[rounds.length - 1]; }, writeNow: () => { throw new Error("not expected"); }, stopped: () => false, hasTime: () => hasTime })) {
    if (ev.type === "step") screen = "";
    if (ev.type === "text") screen += ev.text;
  }
  return { screen, rounds: rounds.map((r) => ({ tools: r.tools, last: r.messages.at(-1).content, roles: r.messages.map((m) => m.role).join() })), cut: so.cut };
}
const GOOD = "It is by Sample High Grove.", BAD = "It is by Sample High Grove, out of Sample Missy Baba.";

test("a supported answer is asked for once", async () => {
  const r = await run([pass(step("", "web_search"), step(GOOD))]);
  assert.deepEqual([r.screen, r.rounds.length], [GOOD, 1]);
});

test("a made-up name is named to the AI, which writes the answer again without lookups", async () => {
  const r = await run([pass(step("", "web_search"), step(BAD)), pass(step(GOOD))]);
  assert.equal(r.screen, GOOD);
  assert.equal(r.rounds[1].tools, false);
  assert.match(r.rounds[1].last, /Sample Missy Baba/);
  assert.equal(r.rounds[1].roles, "user,assistant,user");
});

test("an answer from memory alone has to look it up", async () => {
  const r = await run([pass(step(BAD)), pass(step("", "web_search"), step(GOOD))]);
  assert.deepEqual([r.screen, r.rounds[1].tools], [GOOD, true]);
});

test("what is still not matched is said, never more than three rounds", async () => {
  const r = await run([pass(step(BAD)), pass(step("", "web_search"), step(BAD)), pass(step(BAD))]);
  assert.deepEqual([r.screen, r.rounds.length, r.rounds[2].roles], [BAD + NOT_MATCHED, 3, "user,assistant,user,assistant,user"]);
});

test("no time left, or a second try that fails, keeps the answer and says so", async () => {
  assert.equal((await run([pass(step(BAD))], false)).screen, BAD + NOT_MATCHED);
  const r = await run([pass(step("", "web_search"), step(BAD)), pass({ type: "start-step" }, { type: "text-delta", text: "Half" }, new Error("busy"))]);
  assert.deepEqual([r.screen, r.cut], [BAD + NOT_MATCHED, false]);
});

test("a list with no name or number still has to be looked up, unless it cites what was given or offers a button", async () => {
  const real = (text) => text.includes("[104]");
  const list = "Martingales, blinkers and ear plugs are banned.";
  const r = await run([pass(step(list)), pass(step("", "web_search"), step(GOOD))], true, real);
  assert.deepEqual([r.screen, r.rounds.length], [GOOD, 2]);
  assert.equal((await run([pass(step(`${list} [199]`)), pass(step("", "web_search"), step(GOOD))], true, real)).rounds.length, 2, "a made-up source number");
  for (const fine of [pass(step(`${list} [104]`)), pass(step(list, "open_feature"), step("Tap it."))]) assert.equal((await run([fine], true, real)).rounds.length, 1);
});

test("a promise to look it up is not an answer, even after a lookup", async () => {
  const r = await run([pass(step("", "web_search"), step("I'll look this up for you.")), pass(step("", "web_search"), step(GOOD))]);
  assert.deepEqual([r.screen, r.rounds[1].tools], [GOOD, true]);
  assert.equal((await run([pass(step("", "web_search"), step(`${GOOD} If you want, let me know and I'll look for more.`.repeat(3)))])).rounds.length, 1);
});
