// Holidays, quarters, weekends and stretches of time, advice, the story around a question, and a shoe that came off.
import test from "node:test";
import assert from "node:assert/strict";
import { datesIn, periodsIn, unreadPeriods } from "../../src/features/chat-ai/domain/guided/pieces/index.ts";
import { readAsk, withBefore } from "../../src/features/chat-ai/domain/guided/cards/ask.ts";
import { wantsAdvice } from "../../src/features/chat-ai/domain/guided/cards/advice.ts";
import { splitStory, withoutLead } from "../../src/features/chat-ai/domain/guided/cards/story.ts";
import { cardsFor } from "../../src/features/chat-ai/domain/guided/cards/index.ts";

const TODAY = "2026-12-29"; // a Tuesday
const days = (text, lean = "past", today = TODAY) => datesIn(text, today, lean).map((d) => d.day);
const spans = (text, today = TODAY) => periodsIn(text, today).map((p) => [p.start, p.end]);

test("holidays are the right day, the one behind or the one ahead", () => {
  assert.deepEqual(days("ridden on thanksgiving"), ["2026-11-26"]);
  assert.deepEqual(days("the day after thanksgiving"), ["2026-11-27"]);
  assert.deepEqual(days("the day before christmas"), ["2026-12-24"]);
  assert.deepEqual(days("wormed on labor day"), ["2026-09-07"]);
  assert.deepEqual(days("rode on memorial day"), ["2026-05-25"]);
  assert.deepEqual(days("due by halloween", "future"), ["2027-10-31"]);
  assert.deepEqual(days("rode on new year's eve"), ["2025-12-31"], "this year's has not come yet");
  assert.deepEqual(spans("rides since thanksgiving"), [["2026-11-26", TODAY]]);
});
test("a holiday in the name of a thing is no day", () => {
  assert.deepEqual(days("the thanksgiving ride"), []);
  assert.deepEqual(days("a christmas party"), []);
});
test("quarters, by name and by number", () => {
  assert.deepEqual(spans("spent last quarter"), [["2026-07-01", "2026-09-30"]]);
  assert.deepEqual(spans("spent this quarter"), [["2026-10-01", "2026-12-31"]]);
  assert.deepEqual(spans("spent last quarter", "2027-02-10"), [["2026-10-01", "2026-12-31"]]);
  assert.deepEqual(spans("spent in q2"), [["2026-04-01", "2026-06-30"]]);
  assert.deepEqual(spans("spent in q4 of 2025"), [["2025-10-01", "2025-12-31"]]);
  assert.deepEqual(spans("spent in q3", "2026-02-10"), [["2025-07-01", "2025-09-30"]], "not one that has not begun");
  assert.equal(unreadPeriods("my quarter horse", TODAY).length, 0);
  assert.equal(unreadPeriods("two quarters ago", TODAY).length, 1);
});
test("a weekend is Saturday and Sunday, and is not guessed on one", () => {
  assert.deepEqual(spans("rides last weekend"), [["2026-12-26", "2026-12-27"]]);
  assert.deepEqual(spans("rides this weekend"), [["2027-01-02", "2027-01-03"]]);
  assert.deepEqual(spans("rides last weekend", "2026-12-26"), []);
});
test("a stretch of time nobody could read gives no answer", () => {
  for (const text of ["how many rides a couple weekends back", "what did i spend the month before last", "what did i spend earlier", "rides since the clinic"])
    assert.equal(readAsk(text, TODAY).unreadable, true, text);
  for (const text of ["what did i spend this month", "how many rides", "how old is the 3 year old"]) assert.equal(readAsk(text, TODAY).unreadable, false, text);
});
test("a day that was only told does not carry into the next question", () => {
  const now = readAsk("how many rides", TODAY);
  assert.equal(withBefore(now, readAsk("he went lame yesterday", TODAY), true, "how many rides").unreadable, true);
  assert.equal(withBefore(now, readAsk("what did i do yesterday?", TODAY), true, "how many rides").unreadable, false);
});
test("a lost shoe is no shoeing", () => {
  for (const text of ["dusty threw a shoe", "his shoe came off", "which one is missing a shoe"]) assert.equal(readAsk(text, TODAY).unreadable, true, text);
  assert.equal(readAsk("when did dusty get new shoes", TODAY).unreadable, false);
});
test("advice goes to the ordinary chat, a question about the records does not", () => {
  for (const text of ["how often should Dusty be wormed", "is it ok to ride Dusty after shots", "what do you recommend for thrush", "how long is a mare usually pregnant", "why is he losing weight"]) assert.equal(wantsAdvice(text), true, text);
  for (const text of ["when should Dusty be due again", "would you kindly tell me when Dusty was wormed", "how much did I spend on hay", "when was Dusty last shod"]) assert.equal(wantsAdvice(text), false, text);
});
test("the question is told apart from the story around it", () => {
  assert.deepEqual(splitStory("It rained all week. When was Dusty last shod? Thanks so much"), { ask: "When was Dusty last shod?", story: "It rained all week." });
  const two = "When was Dusty shod? When was Lucy shod?", narrowed = "Only counting the paid ones. How many lessons were there?";
  assert.deepEqual(splitStory(two), { ask: two, story: "" });
  assert.deepEqual(splitStory(narrowed), { ask: narrowed, story: "" });
  assert.equal(withoutLead("it got me wondering what I paid for hay", TODAY, []), "what I paid for hay");
  for (const kept of ["my sister asked me to check what I paid for hay", "last month I was wondering what I paid"]) assert.equal(withoutLead(kept, TODAY, []), kept);
});
test("nothing in the days asked about: the newest one at any other time is said too", () => {
  const horse = { id: "d", name: "Dusty Rose", barnName: "Dusty", breed: null, sex: null, color: null, foalYear: null, registryRef: null };
  const part = (rows) => ({ rows, failed: false, cut: false });
  const care = [{ id: "1", animalId: "d", kind: "deworm", date: "2026-08-02", details: {}, title: "", area: "vaccines", cost: null, createdAt: "2026-08-02" }];
  const cards = cardsFor("was Dusty wormed this month", { horses: part([horse]), care: part(care), calendar: { ...part([]), start: "2025-12-29", end: "2027-12-29" } }, TODAY, "America/Chicago");
  assert.match(cards.find((c) => c.id === "worm-last").text, /^No worming is on record for Dusty from Dec 1, 2026 to Dec 31, 2026\. The newest one at any other time is Aug 2, 2026/);
});
test("a day of the month said in words is that day, never the whole month", () => {
  assert.deepEqual(days("on the fifteenth of January", "future"), ["2027-01-15"]);
  assert.deepEqual(days("paid on the twenty-third instant"), ["2026-12-23"]);
  assert.deepEqual(days("paid on the twentieth"), ["2026-12-20"]);
  assert.deepEqual(days("October third"), ["2026-10-03"]);
  assert.deepEqual(days("the second time she came first"), []);
  const { period } = readAsk("did i ride on the fifteenth of October", TODAY);
  assert.deepEqual([period.start, period.end], ["2026-10-15", "2026-10-15"]);
});
test("the second Friday in a month, and a week ago Tuesday", () => {
  assert.deepEqual(days("the second friday in january", "future"), ["2027-01-08"]);
  assert.deepEqual(days("the last friday of november"), ["2026-11-27"]);
  assert.deepEqual(days("first monday of next month", "future"), ["2027-01-04"]);
  assert.deepEqual(days("a week ago tuesday"), ["2026-12-22"]);
  assert.deepEqual(days("three weeks ago friday"), ["2026-12-04"]);
  assert.deepEqual(days("3 weeks ago on friday"), [], "that can be two different Fridays");
});
test("from now to the middle of a month", () => {
  assert.deepEqual(spans("what is on between now and like the middle of january"), [[TODAY, "2027-01-15"]]);
  assert.deepEqual(spans("what is on from now to the end of january"), [[TODAY, "2027-01-31"]]);
});
