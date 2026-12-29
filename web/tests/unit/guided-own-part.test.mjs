// The part of a subject that was asked is settled by code, so an AI that picks any line at all still answers it.
import test from "node:test";
import assert from "node:assert/strict";
import { fitting, partWords } from "../../src/features/chat-ai/domain/guided/cards/part.ts";

const card = (id, text = id) => ({ id, words: [], asks: id, text, href: "/", about: "" });
const ids = (said, list, more = {}) => fitting(list.map((id) => card(id)), { said, future: false, compares: false, ...more }).map((c) => c.id);
const CARE = ["worm-what", "worm-last", "worm-count", "worm-due", "worm-current"].filter((x) => x !== "worm-what");

test("care: the last one, the next one, how many, or how it stands", () => {
  for (const [said, id] of [["when was he last wormed", "worm-last"], ["when is he due for worming", "worm-due"], ["how many times was he wormed", "worm-count"], ["is he behind on worming", "worm-current"], ["did he get wormed", "worm-last"]])
    assert.deepEqual(ids(said, CARE), [id], said);
  assert.deepEqual(ids("wormed", CARE, { future: true }), ["worm-due"]);
  assert.deepEqual(ids("when is the next one due", ["worm-last"]), [], "a part that is not there leaves no card");
});
test("two kinds of care are answered together, and the narrow one stands for the wide one", () => {
  const [both] = fitting([card("coggins-last", "C."), card("vaccine-last", "V.")], { said: "last coggins and shots", future: false, compares: false });
  assert.equal(both.text, "C. V.");
  assert.deepEqual(ids("last time teeth were floated", ["float-last", "dental-last"]), ["float-last"]);
  assert.deepEqual(ids("next coggins and shots", ["coggins-due", "vaccine-last"]), [], "half an answer is no answer");
});
test("money, rides, goals, calendar, weight and cattle", () => {
  const money = ["money-total-all", "money-last-all", "money-kinds-all", "money-horses-all", "money-total-year", "money-total-month"];
  for (const [said, list, id] of [
    ["how much did we spend", money, "money-total-all"], ["when did i last pay him", money, "money-last-all"], ["how much on each horse", money, "money-horses-all"], ["what did i spend the most on", money, "money-kinds-all"],
    ["how many times did i ride", ["rides-last", "rides-count"], "rides-count"], ["when did i last ride", ["rides-last", "rides-count"], "rides-last"],
    ["what goals are still open", ["goals-met", "goals-open"], "goals-open"], ["what goals have we knocked out", ["goals-open", "goals-met"], "goals-met"], ["what are my goals", ["goals-met", "goals-open"], "goals-open"],
    ["anything past due", ["calendar-next", "calendar-overdue"], "calendar-overdue"], ["what is due", ["calendar-next", "calendar-overdue"], "calendar-next"],
    ["has she gained weight", ["vitals-latest", "vitals-change"], "vitals-change"], ["what does she weigh", ["vitals-latest", "vitals-change"], "vitals-latest"],
    ["how many runs", ["stock-days", "stock-compare"], "stock-days"], ["who is the dam", ["details-dam"], "details-dam"],
  ]) assert.deepEqual(ids(said, list), [id], said);
  assert.deepEqual(ids("which steers and how many times was each run", ["stock-count"]), []);
});
test("two subjects that both fit leave no card, and a search only quotes", () => {
  assert.deepEqual(ids("coggins for the trail ride", ["coggins-last", "rides-last", "rides-count"]), []);
  assert.deepEqual(ids("stitches", ["search"]), ["search"]);
  assert.deepEqual(ids("next ride", ["rides-last", "rides-count", "calendar-next"]), ["calendar-next"]);
});
test("a short follow-up asks for the same part as the message before", () => {
  assert.equal(partWords("and tango?", "when is she due"), "when is she due and tango?");
  assert.equal(partWords("and when is he due", "when was she last done"), "and when is he due");
});
