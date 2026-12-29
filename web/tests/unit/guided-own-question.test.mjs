// answerOwn with pretend AIs. A pretend AI proves the code only: the member never hears anything the records do not hold.
import test from "node:test";
import assert from "node:assert/strict";
import { answerOwn } from "../../src/features/chat-ai/domain/guided/question.ts";
import { askBack, readAs } from "../../src/features/chat-ai/domain/guided/cards/hints.ts";
import { THEMES } from "../../src/features/chat-ai/domain/guided/cards/subjects.ts";
import { cardsFor } from "../../src/features/chat-ai/domain/guided/cards/index.ts";

const TODAY = "2026-12-29", TZ = "America/Chicago";
const part = (rows) => ({ rows, failed: false, cut: false });
const context = { today: TODAY, tz: TZ, words: { pick: "Pick one number. {{question}} {{none}}", copy: "", none: "NONE" }, most: 6, reply: 40, emergency: [" down and can't "] };
const horse = (id, name, barnName) => ({ id, name, barnName, breed: null, sex: null, color: null, foalYear: null, registryRef: null });
const rec = (id, animalId, kind, date) => ({ id, animalId, kind, date, details: {}, title: "", area: "health", cost: null, createdAt: date });
const records = {
  horses: part([horse("d", "Dusty Rose Bar", "Dusty"), horse("l", "Maple Lantern", "Lucy")]),
  care: part([rec("1", "d", "deworm", "2026-11-03"), rec("2", "d", "trim", "2026-10-15"), rec("3", "l", "vaccine", "2026-04-02")]),
  calendar: { rows: [], failed: false, cut: false, start: "2025-12-29", end: "2027-12-29" },
  expenses: { rows: [], failed: false, cut: false, start: "1900-01-01", end: "9999-12-31" },
};

const lines = (ask) => [...ask.prompt.matchAll(/^(\d+)\. (.*)$/gm)].map((m) => ({ n: m[1], text: m[2] }));
/** Picks the line that asks exactly this, or "none of these". */
const right = (asks) => async (ask) => { const all = lines(ask); return (all.find((l) => l.text === asks) ?? all.find((l) => l.text.startsWith("None of"))).n; };
const one = async () => "1";
const zero = async () => "0";
const none = async (ask) => lines(ask).find((l) => l.text.startsWith("None of")).n;
const dice = (seed) => { let s = seed; return async (ask) => { s = (s * 48271) % 2147483647; const all = lines(ask); return all[s % all.length].n; }; };

const MESSAGES = [
  ["when was Dusty last wormed?", "When was the last worming for Dusty?", /Dusty's last worming on record: Nov 3, 2026/],
  ["when is Dusty due for worming", "When is the next worming due for Dusty?", /no open calendar date/],
  ["when was Lucy last wormed", "When was the last worming for Lucy?", /No worming is on record for Lucy\./],
  ["did Lucy get her shots", "When was the last vaccine for Lucy?", /Apr 2, 2026/],
  ["how much did I spend this month", "How much did I spend this month?", /No expenses from Dec 1, 2026 to Dec 31, 2026 are in your money records/],
];

test("an AI that picks right gets the right card", async () => {
  for (const [message, asks, want] of MESSAGES) {
    const got = await answerOwn(right(asks), message, "", records, context);
    assert.equal(typeof got, "object", `${message}: ${got} of ${cardsFor(message, records, TODAY, TZ).map((c) => c.asks)}`);
    assert.match(got.text, want, message);
    assert.equal(got.links.length, 1);
    assert.match(got.links[0].href, /^\//);
  }
});

test("bad AIs only ever give a true card, don't have it, or not mine", async () => {
  const messages = [...MESSAGES.map((m) => m[0]), "when was Thunder wormed", "Dusty is colicking", "what is the weather", "who won the finals", "when was my horse first wormed", "and Lucy?"];
  const bad = [one, zero, none, async () => "", async () => "1 or 2", async () => "the first one", dice(1), dice(7), dice(99), dice(12345)];
  let answered = 0;
  for (const say of bad) {
    for (const message of messages) {
      const before = message === "and Lucy?" ? "when was Dusty wormed" : "";
      const got = await answerOwn(say, message, before, records, context);
      if (got === "not mine" || got === "don't have it") continue;
      answered++;
      // Every card the code could write for it, whatever subject a bad AI names. All of them are true.
      const nets = THEMES.flatMap((t) => (t.parts ?? [t]).map((p) => p.net));
      const cards = [undefined, {}, ...nets].flatMap((net) => cardsFor(message, records, TODAY, TZ, before, context.emergency, net) ?? []);
      assert.ok(cards.some((c) => c.text === got.text || readAs(c.asks, c.text) === got.text) || THEMES.flatMap((t) => t.parts ?? [t]).some((t) => askBack(t) === got.text), `${message}: ${got.text}`);
    }
  }
  assert.ok(answered > 0);
});

test("an AI that answers 0 or none never gets a card out", async () => {
  for (const say of [zero, none]) {
    assert.equal(await answerOwn(say, "when was Dusty last wormed", "", records, context), "don't have it");
    assert.equal(await answerOwn(say, "when did the farrier come", "", records, context), "not mine");
  }
});

test("not mine and don't have it", async () => {
  const say = async () => { throw new Error("the AI must not be asked"); };
  const rows = [
    ["when was Thunder last wormed", "not mine"], ["Dusty is colicking", "not mine"], ["my horse is down and can't get up", "not mine"],
    ["how often should I worm", "not mine"], ["what is the weather", "not mine"], ["tell me a joke about my barn", "don't have it"],
    ["when was Dusty first wormed", "don't have it"], ["when was thunder wormed", "not mine"],
  ];
  for (const [message, want] of rows) assert.equal(await answerOwn(say, message, "", records, context), want, message);
});

test("a failing AI is not hidden", async () => {
  await assert.rejects(answerOwn(async () => { throw new Error("down"); }, "when was Dusty wormed", "", records, context), /down/);
});

test("unread horses are said without asking the AI", async () => {
  const unread = { horses: { rows: [], failed: true, cut: false } };
  const got = await answerOwn(async () => "1", "when were my horses wormed", "", unread, context);
  assert.match(got.text, /could not be read/);
});
