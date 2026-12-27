// The contact list, ProDesk and Owner Studio: reading files, waiting taps, drafts and kits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readCells } from "../../src/features/crm/domain/read-cells.ts";
import { readRows } from "../../src/features/crm/domain/read-rows.ts";
import { clockWords, movedIds, stopView, withChanges } from "../../src/features/prodesk/domain/stops.ts";
import { draftNotes } from "../../src/features/prodesk/domain/draft.ts";
import { KIT_CHOICES, isTier, scanPath } from "../../src/features/business-studio/domain/kits.ts";
import { csvText } from "../../src/core/desk/csv.ts";
import { plainProblem, TRY_AGAIN } from "../../src/core/desk/words.ts";

test("cells: quotes hold commas and line breaks, tabs win when the first line has one", () => {
  assert.deepEqual(readCells('\uFEFFa,"b, ""c""\nd"\r\n\r\ne,f'), [["a", 'b, "c"\nd'], ["e", "f"]]);
  assert.deepEqual(readCells("a, b\tc"), [["a, b", "c"]]);
});
test("people: headings in any order, first and last joined, or no headings at all", () => {
  assert.deepEqual(readRows("E-mail,First Name,Last Name,Phone 1 - Value,Groups\nx@example.test,Sample,Rider,555 010 0100,vip; barn"),
    [{ name: "Sample Rider", phone: "555 010 0100", email: "x@example.test", tag: "vip", about: "" }]);
  assert.deepEqual(readRows("Sample Rider,5550100100"), [{ name: "Sample Rider", phone: "5550100100", email: "", tag: "", about: "" }]);
  assert.deepEqual(readRows(""), []);
});
test("a saved file never runs a formula, and plain negative numbers stay numbers", () => {
  assert.equal(csvText(["n"], [["=1+1"], ["-5"], ['a "b", c'], [null]]), "\uFEFFn\r\n'=1+1\r\n-5\r\n\"a \"\"b\"\", c\"\r\n\r\n");
});
const HORSE = { id: "h", name: "Sample Horse", place: "North barn", person: "Sample Owner", phone: "5550100100" };
const STOP = { id: "a", day: "2026-06-01", starts_at: "08:30:00", minutes: 45, person_id: null, horse_ids: ["h", "gone"], place: null, note: null, status: "planned" };
test("a stop shows its own words first, then what its horse has", () => {
  const v = stopView(STOP, [HORSE], []);
  assert.deepEqual([v.time, v.names, v.person, v.place, v.phone], ["8:30 AM", "Sample Horse", "Sample Owner", "North barn", "5550100100"]);
  assert.deepEqual(["00:05:00", "12:00", "23:59:00"].map(clockWords), ["12:05 AM", "12:00 PM", "11:59 PM"]);
  assert.equal(stopView({ ...STOP, horse_ids: [], place: "Gate 2" }, [], []).names, "Stop");
});
test("taps that wait on the phone change the day the way they were made", () => {
  const day = ["a", "b", "c"].map((id) => ({ id, status: "planned" }));
  const now = withChanges(day, [{ stop: "a", status: "done" }, { order: ["c", "a", "b"] }, { stop: "b", status: "gone" }]);
  assert.deepEqual(now.map((s) => `${s.id}:${s.status}`), ["c:planned", "a:done"]);
  assert.equal(day[0].status, "planned");
  assert.deepEqual(movedIds(["a", "b", "c"], 2, -1), ["a", "c", "b"]);
});
test("an AI draft fills only the four boxes, and anything else is thrown out", () => {
  assert.deepEqual(draftNotes('Sure: {"found":" heat ","charge":900,"plan":3}'), { owner_said: "", found: "heat", means: "", plan: "" });
  for (const bad of ["", "no", "{", "{}", '{"found":4}']) assert.equal(draftNotes(bad), null);
});
test("kits and problems in plain words", () => {
  assert.equal(KIT_CHOICES.every((k) => isTier(k.code)), true);
  assert.equal(isTier("toString"), false);
  assert.equal(scanPath("abcd1234"), "/q/abcd1234");
  assert.match(plainProblem("HG_RATE_LIMIT: 5000 at most"), /5,000/);
  assert.equal(plainProblem("HG_OFF", { HG_OFF: "Own words" }), "Own words");
  assert.equal(plainProblem(undefined), TRY_AGAIN);
});
