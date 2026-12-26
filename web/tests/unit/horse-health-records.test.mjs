// Unit tests for finding a record, its boxes, and what changed on it.   node --test tests/unit/horse-health-records.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { keptCost } from "../../lib/kept-cost.ts";
import { mayAddPhotos } from "../../src/features/horse-health/domain/may-add-photos.ts";
import { NO_FILTER, boxLines, findRecords, isFiltering, toFilter } from "../../src/features/horse-health/domain/find-records.ts";
import { filledBoxes, readBoxes } from "../../src/features/horse-health/domain/read-boxes.ts";
import { recordsAt, spotCounts } from "../../src/features/horse-health/domain/injuries.ts";
import { changeSteps, changesBetween } from "../../src/features/horse-health/domain/history.ts";

const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x); return f; };
const rec = (o) => ({ kind: "vet_visit", title: "Checkup", date: "2026-03-01", details: {}, ...o });
const RECORDS = [rec({ details: { findings: "Heat in the left front" } }), rec({ kind: "vaccine", title: "West Nile", date: "2026-05-01" }), rec({ title: "Stitches", date: "2026-06-01", details: { spots: ["left_front_knee"] } })];
const name = (k) => ({ vet_visit: "Vet visit", vaccine: "Vaccine" })[k];

test("the search box, kind and dates each narrow the list, and every word must be there", () => {
  const f = (o) => findRecords(RECORDS, { ...NO_FILTER, ...o }, name).map((r) => r.title);
  assert.deepEqual(f({ words: "front heat" }), ["Checkup"]);
  assert.deepEqual(f({ words: "heat west" }), []);
  assert.deepEqual(f({ words: "left front knee" }), ["Stitches"]);
  assert.deepEqual(f({ words: "vaccine" }), ["West Nile"]);
  assert.deepEqual(f({ kind: "vet_visit", from: "2026-04-01" }), ["Stitches"]);
  assert.deepEqual(f({ to: "2026-05-01" }), ["Checkup", "West Nile"]);
});
test("a made-up date in the address is left out", () => {
  assert.equal(isFiltering(toFilter({ from: "2026-13-45", q: "  " })), false);
  assert.equal(toFilter({ q: "x".repeat(500) }).words.length, 80);
});
test("only boxes the form had are read; an empty one clears", () => {
  assert.deepEqual(readBoxes(form({ findings: "" }), ["findings", "spots"]), { findings: null, spots: null });
  assert.deepEqual(filledBoxes(form({ findings: "Fine", spots: ["left_front_knee", "left_front_knee", "Bad Spot"] }), ["findings", "spots"]), { findings: "Fine", spots: ["left_front_knee"] });
});
test("the notes and the spots get their own place, not a line of boxes", () => assert.deepEqual(boxLines(RECORDS[0]), []));
test("spots are counted across records", () => {
  assert.equal(spotCounts(RECORDS).get("left_front_knee"), 1);
  assert.deepEqual(recordsAt(RECORDS, "left_front_knee").map((r) => r.title), ["Stitches"]);
  assert.equal(recordsAt(RECORDS, "").length, RECORDS.length);
});
const copy = (o) => ({ occurred_on: "2026-01-01", title: "Shots", kind: "vaccine", next_due_on: null, expires_on: null, details: {}, ...o });
test("a change is told as before and after, and inside marks stay hidden", () => {
  assert.deepEqual(changesBetween(copy({ details: { app_kind: "a" } }), copy({ title: "Spring shots", next_due_on: "2027-01-01", details: { app_kind: "b" } })),
    [{ label: "Title", before: "Shots", after: "Spring shots" }, { label: "Next due", before: "empty", after: "Jan 1, 2027" }]);
});
test("each step is compared with the one after it, the newest with today's record", () => {
  const row = (id, title) => ({ id, record_id: "r", action: "changed", reason: null, before: copy({ title }), who: null, changed_at: "", put_back_at: null });
  const steps = changeSteps([row("2", "B"), row("1", "A")], copy({ title: "C" }));
  assert.deepEqual(steps.map((s) => [s.lines[0].before, s.lines[0].after]), [["B", "C"], ["A", "B"]]);
});

test("a cost goes out only with a record that came back and isn't kept", () => {
  assert.deepEqual([keptCost(null, null), keptCost("r", { only_me: false })], [false, false]);
  assert.deepEqual([keptCost("r", { only_me: true }), keptCost("r", null), keptCost("r", undefined)], [true, true, true]);
});
test("photos can be added by the owner, or by a helper when members can see the horse", () => {
  const horse = (o) => ({ owner_id: "me", visibility: "private", hidden_at: null, ...o });
  assert.deepEqual([mayAddPhotos(horse(), "me"), mayAddPhotos(horse(), "vet"), mayAddPhotos(horse({ visibility: "members" }), "vet")], [true, false, true]);
  assert.deepEqual([mayAddPhotos(horse({ visibility: "members", hidden_at: "2026-01-01" }), "vet"), mayAddPhotos(null, "me"), mayAddPhotos(horse(), null)], [false, false, false]);
});
