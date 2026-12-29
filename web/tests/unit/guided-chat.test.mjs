// The guided flow as the chat calls it, on a stand-in database and a pretend AI, which proves the code only.   node --test tests/unit/guided-chat.test.mjs
import { registerHooks } from "node:module";
import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { barn, TODAY } from "./fixtures/agent-world.mjs";
import { limits, questionWords, words } from "../../scripts/guided-ai-test/words.mjs";

const AI = "data:text/javascript,export const extractJson = async (ask) => ({ output: ask.parse(await globalThis.__ai(ask)) });";
registerHooks({ resolve: (name, context, next) => (name === "@core/ai" && context.parentURL?.includes("/services/guided/") ? { url: AI, shortCircuit: true } : next(name, context)) });
const HOME = "../../src/features/chat-ai/";
const { guidedChat } = await import(`${HOME}services/guided/chat.ts`);
const { guidedOn } = await import(`${HOME}services/guided/is-on.ts`);
const { confirmAction } = await import(`${HOME}services/confirm-action.ts`);
const { AGENT_ACTIONS } = await import(`${HOME}config/agent-actions/index.ts`);
const { forgetLiveSettings } = await import("../../src/core/policy/live.ts");
console.error = () => {};

const bits = (text) => new Set(text.toLowerCase().match(/[a-z]+/g));
/** An AI that reads: the line that shares the most words with the message, never the "none of these" one. */
const reader = async ({ prompt }) => {
  const said = bits(prompt.split('"""')[1]), lines = [...prompt.matchAll(/^(\d+)\. (.*)$/gm)].filter((m) => !/^(Something else|None of these)/.test(m[2]));
  const shared = (m) => [...bits(m[2])].filter((w) => said.has(w)).length;
  return lines.sort((a, b) => shared(b) - shared(a) || a[2].localeCompare(b[2]))[0]?.[1] ?? "0";
};
const UNKNOWN = "I couldn't match that.";
const SETTINGS = {
  chat_guided_choices: limits.most, chat_guided_reply_tokens: limits.reply, chat_guided_seconds: 40, chat_guided_instruction: words.pick, chat_guided_unknown: UNKNOWN,
  ai_emergency_words: "colic", chat_question_starts: questionWords.questionStarts, chat_order_starts: questionWords.orderStarts, chat_order_words: questionWords.orderWords, chat_hello_words: questionWords.hellos,
};
const ALL = new Set(Object.keys(AGENT_ACTIONS));
const say = (message, over = {}) => guidedChat({ message, before: [], allowed: ALL, conversationId: null, usage: { userId: "u", conversationId: null }, onPage: false, ...over });
const turns = (...said) => said.map((content, i) => ({ role: i % 2 ? "assistant" : "user", content }));
const TRIM = "Log a trim for Dusty today";
const timeout = AbortSignal.timeout;

beforeEach(() => {
  mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) });
  AbortSignal.timeout = timeout; globalThis.__ai = reader; forgetLiveSettings();
});

test("something to do becomes a card with every detail, and only the tap saves it", async () => {
  const { cards, writes } = barn({ settings: SETTINGS });
  const { reply } = await say(TRIM);
  assert.match(reply.text, /^Nothing is saved yet\./);
  assert.match(reply.text, /- Horse: Dusty\n- Kind: trim\n- Day: Dec 29, 2026/);
  assert.deepEqual([reply.actions.map((a) => a.href), cards.map((c) => c.status), writes], [[`/ai/do/${cards[0].id}`], ["pending"], []]);
  assert.equal((await confirmAction(cards[0].id)).ok, true);
  assert.deepEqual(writes, ["care_record_add"]);
});

test("a missing detail is asked for, and the reply fills it", async () => {
  const { cards } = barn({ settings: SETTINGS });
  const asked = (await say("Log a trim today")).reply;
  assert.match(asked.text, /horse/i);
  assert.deepEqual([asked.actions, cards], [[], []]);
  const { reply } = await say("Dusty", { before: turns("Log a trim today", asked.text) });
  assert.match(reply.text, /- Horse: Dusty/);
  assert.equal(cards.length, 1);
});

test("a typed yes or no to a card saves nothing, makes no second card, and says where to tap", async () => {
  const { cards, writes } = barn({ settings: SETTINGS });
  const { reply } = await say(TRIM);
  for (const [typed, says] of [["yes", /tap Confirm on it/], ["ok", /tap Confirm on it/], ["no", /tap Cancel on it/]]) {
    const next = (await say(typed, { before: turns(TRIM, reply.text) })).reply;
    assert.match(next.text, says);
    assert.match((await say("yes", { before: turns(typed, next.text) })).reply.text, /tap Confirm on it/);
  }
  assert.deepEqual([cards.length, writes], [1, []]);
});

test("a question about their own records is answered from them, with no card", async () => {
  const { cards, writes } = barn({ settings: SETTINGS });
  const { reply } = await say("What color is Dusty?");
  assert.match(reply.text, /bay/);
  assert.deepEqual([cards, writes], [[], []]);
});

test("a general question goes to the ordinary chat without actions", async () => {
  barn({ settings: SETTINGS });
  assert.equal(await say("What do horses eat in winter?"), "no actions");
});

test("an AI that can't pick a line says it can't match, never a guess; on a page the ordinary chat answers, since it can read the page", async () => {
  barn({ settings: SETTINGS });
  globalThis.__ai = async () => "I am not sure";
  assert.equal((await say("What color is Dusty?")).reply?.text, UNKNOWN);
  assert.equal(await say("What color is Dusty?", { onPage: true }), "no actions");
});

test("an action Admin has off makes no card", async () => {
  const { cards } = barn({ settings: SETTINGS });
  await say(TRIM, { allowed: new Set([...ALL].filter((k) => k !== "log_care")) });
  await say(TRIM, { allowed: new Set() });
  assert.deepEqual(cards.filter((c) => c.action === "log_care"), []);
});

test("out of time, stopped, or no AI: the ordinary chat answers, and no card turns up later", async () => {
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const slow = async (ask) => { await wait(40); return reader(ask); };
  const { cards } = barn({ settings: SETTINGS });
  AbortSignal.timeout = () => timeout(10); globalThis.__ai = slow;
  assert.equal(await say(TRIM), "ordinary");
  AbortSignal.timeout = timeout;
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 10);
  assert.equal(await say(TRIM, { signal: stop.signal }), "ordinary");
  globalThis.__ai = async () => { throw new Error("no AI"); };
  assert.equal(await say(TRIM), "ordinary");
  await wait(150);
  assert.deepEqual(cards, []);
});

test("a setting that is missing leaves the message to the ordinary chat", async () => {
  const { cards } = barn({ settings: { ...SETTINGS, chat_guided_instruction: undefined } });
  assert.equal(await say(TRIM), "ordinary");
  assert.deepEqual(cards, []);
});

test("the switch is on only when Admin's value is exactly true", async () => {
  for (const [value, on] of [[true, true], [false, false], ["true", false], [undefined, false]]) {
    barn({ settings: value === undefined ? {} : { chat_guided_flow: value } });
    assert.equal(await guidedOn(), on, String(value));
  }
});
