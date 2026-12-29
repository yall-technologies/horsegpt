// A day or a stretch typed loosely is read, asked about, or left unanswered. It never turns into today.   node --test tests/unit/guided-loose-time.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { looseTimes, spellTimes } from "../../src/features/chat-ai/domain/guided/pieces/index.ts";
import { cardsFor } from "../../src/features/chat-ai/domain/guided/cards/index.ts";
import { assumedDay } from "../../src/features/chat-ai/domain/guided/actions/details.ts";
import { withoutTaps, withTaps } from "../../src/features/chat-ai/domain/guided/chat-lines.ts";
import { run, TODAY } from "./guided-act-fixtures.mjs";

const spell = (text) => spellTimes(text, new Set(["fridy"]));

test("a time word that can be read one way is written out", () => {
  for (const [said, want] of [["lastnight", "last night"], ["lastfri", "last fri"], ["twodaysago", "two days ago"], ["3daysago", "3 days ago"], ["weekago", "week ago"], ["thisyear", "this year"], ["yday", "yesterday"],
    ["thrsdy", "thursday"], ["satruday", "saturday"], ["last wk", "last week"], ["2 mnths ago", "2 months ago"], ["2day", "today"]]) assert.equal(spell(said), want);
});
test("everyday words, ages and names stay as they are", () => {
  for (const said of ["friend", "sturdy", "money", "stray", "birthday", "everyday", "yes", "yard", "8 yr old", "Mondays", "Fridy", "sandy", "within", "satin", "moaning"]) {
    assert.equal(spell(said), said); if (said !== "Fridy") assert.deepEqual(looseTimes(said), []);
  }
});

const DAYS = [["lastnight", "2026-12-28"], ["ystrday", "2026-12-28"], ["yday", "2026-12-28"], ["lastfri", null], ["satruday", "2026-12-26"], ["twodaysago", "2026-12-27"], ["lastnght", null], ["wensday", null], ["yestrdey", null], ["the othernight", null],
  ["last wk", null], ["a wk ago", "2026-12-22"], ["earlier in the wk", null], ["a cpl days ago", null], ["last mo", null], ["the othr nite", null], ["sometime lastweek", null], ["nite before last", "2026-12-27"]];
const TOLD = ["I spent $45 on feed", "log a ride on Dusty for 45 minutes", "log Dusty temp 101.2 pulse 40", "log that Dusty got wormed", "log 5 runs on steer 14", "report Dusty stolen from the pasture"];
for (const told of TOLD) {
  test(`${told}: no loose day becomes today`, async () => {
    for (const [said, day] of DAYS) for (const message of [`${told} ${said}`, `${said} ${told}`]) {
      const got = await run(message);
      if (typeof got === "string") continue;
      if (got.ask || got.say) continue;
      const { key, args } = [got.propose].flat()[0];
      assert.equal(assumedDay(key, args), null, `${message}: ${JSON.stringify(args)}`);
      assert.notEqual(args.date, TODAY, message);
      if (day) assert.equal(args.date, day, message);
    }
  });
}
test("a day not understood is asked for with days to tap, and the tap fills it", async () => {
  const first = "I spent $45 on feed lastnght", got = await run(first);
  assert.match(got.ask, /lastnght/); assert.deepEqual(got.taps, ["Today", "Yesterday", "Dec 27, 2026"]);
  for (const [tap, day] of [["Today", "2026-12-29"], ["Yesterday", "2026-12-28"], ["Dec 27, 2026", "2026-12-27"]]) {
    const next = await run(tap, { before: [{ role: "user", content: first }, { role: "assistant", content: got.ask }] });
    assert.equal(next.propose?.args.date, day, tap); assert.equal(next.propose.args.notes ?? "", "");
  }
});
test("the buttons are cut from the question before a reply is matched to it", () => {
  const before = [{ role: "user", content: "hi" }, { role: "assistant", content: withTaps("What day?", ["Today", "Yesterday"]) }];
  assert.equal(withoutTaps(before)[1].content, "What day?"); assert.equal(withTaps("What day?"), "What day?");
});

const part = (rows) => ({ rows, failed: false, cut: false });
const spent = (date, cents) => ({ id: date, date, kind: "feed", cents, vendor: null, notes: "hay", animalId: null, splits: [], fromRecord: false, receiptPath: null });
const RECORDS = { horses: part([]), expenses: { ...part([spent("2026-11-10", 5000), spent("2026-12-10", 10000), spent("2025-11-10", 2000), spent("2025-06-10", 700)]), start: "1900-01-01", end: "9999-12-31" } };
const money = (message, before = "") => cardsFor(message, RECORDS, TODAY, "America/Chicago", before)?.map((c) => c.text).join(" ") ?? "";

test("after this year or this month, 'the last' one is the one before it, about the same thing", () => {
  const year = money("And the last year, how much?", "How much did I spend on hay this year?");
  assert.match(year, /\$27\.00/); assert.match(year, /Jan 1, 2025/); assert.doesNotMatch(year, /2026/);
  assert.match(money("and the last month?", "How much did I spend on hay this month?"), /\$50\.00/);
  assert.match(money("and the last year?", "How much did I spend on hay so far this year?"), /\$27\.00/);
});
test("by itself, or after a stretch that is no calendar one, it is the time up to today", () => {
  assert.match(money("How much did I spend on hay in the last year?"), /\$150\.00/);
});
test("when it could be two stretches there is no answer", () => {
  assert.equal(money("and the last year?", "How much did I spend on hay in 2025?"), "");
  assert.equal(money("and the last year?", "How much did I spend on hay this month?"), "");
});
test("a stretch not understood gives no total", () => {
  for (const said of ["lastyer", "lst yeer", "lasmonth", "in the yearr", "thismnth", "ovr the wintr", "lastnght", "sinse janurary", "the othr week"]) assert.equal(money(`How much did I spend on hay ${said}?`), "", said);
  assert.match(money("How much did I spend on hay lastmonth?"), /\$50\.00/);
  assert.match(money("How much did I spend on hay thisyear?"), /\$150\.00/);
});
