// The contact list, ProDesk and Owner Studio: reading files, waiting taps, drafts and kits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readCells } from "../../src/features/crm/domain/read-cells.ts";
import { readRows } from "../../src/features/crm/domain/read-rows.ts";
import { clockWords, movedIds, stopView, withChanges } from "../../src/features/prodesk/domain/stops.ts";
import { draftNotes } from "../../src/features/prodesk/domain/draft.ts";
import { KIT_CHOICES, isTier, scanPath } from "../../src/features/business-studio/domain/kits.ts";
import { moveWords } from "../../src/features/prodesk/domain/stock-log.ts";
import { nextSheet, openSheet, pressedSave, typedOn } from "../../src/features/prodesk/domain/sheet.ts";
import { add, list, refuse, remove } from "../../src/features/prodesk/components/offline/queue.ts";
import { BATCH, readBatches } from "../../src/core/data/batches.ts";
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

const phone = () => { const kept = new Map(); return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) }; };
const visitItem = (at, found, more) => ({ kind: "visit", id: "v", at, label: "Visit", page: "p", visit: "v", finish: false, p: { found }, ...more });
test("a visit the server turned down stays on the phone with the reason until it is saved again", () => {
  const store = phone();
  add(store, "k", visitItem("1", "First words", { finish: true }));
  refuse(store, "k", "v", "1", "Not yours.");
  assert.deepEqual(list(store, "k").map((i) => [i.p.found, i.refused]), [["First words", "Not yours."]]);
  add(store, "k", visitItem("2", "Second words"));
  assert.deepEqual(list(store, "k").map((i) => [i.p.found, i.refused, i.finish]), [["Second words", undefined, false]]);
  refuse(store, "k", "v", "1", "Too late.");
  remove(store, "k", "v", "1");
  assert.deepEqual(list(store, "k").map((i) => [i.p.found, i.refused]), [["Second words", undefined]], "an old answer never touches a newer save");
});
const words = (found) => ({ horse_id: "h", visited_on: "2026-06-01", stop_id: null, owner_said: "", found, means: "", plan: "", work: [], charge_cents: null, next_on: "" });
const at = (time, found) => ({ at: time, fields: words(found) });
test("a visit opened again shows the words still waiting on the phone, and never slips back to the old ones", () => {
  const old = at("s1", "Old"), kept = at("p1", "New"), cleared = () => false;
  let s = nextSheet(openSheet({ saved: old }), { saved: old, waiting: kept, cleared });
  assert.deepEqual([s.fields.found, s.turn], ["New", 1], "opens with the waiting words");
  s = nextSheet(s, { saved: old, waiting: null, cleared });
  assert.equal(s.fields.found, "New", "sent, and the screen's copy is still the old one");
  s = nextSheet(s, { saved: at("s2", "New"), waiting: null, cleared });
  assert.deepEqual([s.fields.found, s.turn], ["New", 1], "the new copy says the same, so nothing is drawn again");
  assert.equal(nextSheet(s, { saved: at("s3", "Newer"), waiting: null, cleared }).fields.found, "Newer", "follows the server after that");
  const thrown = nextSheet(nextSheet(openSheet({ saved: old }), { saved: old, waiting: kept, cleared }), { saved: old, waiting: null, cleared: () => true });
  assert.equal(thrown.fields.found, "Old", "thrown away on purpose");
});
test("what is being typed is left alone until it is saved, and one more edit after pressing save is too", () => {
  const old = at("s1", "Old"), cleared = () => false;
  let s = typedOn(openSheet({ saved: old }));
  assert.equal(nextSheet(s, { saved: at("s2", "Other"), waiting: at("p0", "Other"), cleared }), s, "typing");
  s = nextSheet(pressedSave(s, "p1", words("Mine"), "s1"), { saved: old, waiting: at("p1", "Mine"), cleared });
  assert.deepEqual([s.typed, s.turn], [false, 0], "saved, nothing drawn again");
  assert.equal(nextSheet(s, { saved: { at: "s2", fields: { ...words("Mine"), next_on: "2026-07-13" } }, waiting: null, cleared }).fields.next_on, "2026-07-13", "the due day the server worked out");
  const again = typedOn(pressedSave(typedOn(openSheet({ saved: old })), "p1", words("Mine"), "s1"));
  assert.equal(nextSheet(again, { saved: at("s2", "Mine"), waiting: at("p1", "Mine"), cleared }), again, "typed on after pressing save");
});
test("a recount that matches is said as a match in the log", () => {
  assert.equal(moveWords("counted", 0, 10, "ml"), "Recount: matched. 10 left.");
  assert.equal(moveWords("got", 1200, 1200, "ml"), "Took in: added 1,200 ml. 1,200 left.");
  assert.equal(moveWords("used", -2.5, 7.5, "ml"), "Used: took off 2.5 ml. 7.5 left.");
});
test("a long list is read to its end, and one batch that fails is never passed off as the whole list", async () => {
  const all = Array.from({ length: 2 * BATCH + 3 }, (_, i) => i), part = async (from, to) => ({ state: "ok", rows: all.slice(from, to + 1) });
  assert.deepEqual((await readBatches(part)).rows, all);
  assert.equal((await readBatches(async (from, to) => ({ state: "ok", rows: all.slice(0, BATCH).slice(from, to + 1) }))).rows.length, BATCH);
  assert.deepEqual(await readBatches((from, to) => (from ? Promise.resolve({ rows: [], state: "error" }) : part(from, to))), { rows: [], state: "error" });
});
