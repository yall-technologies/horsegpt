// Two Coggins for the same test day that disagree: a possible positive decides on every screen, whichever was saved last.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { mayBePositive, positivesFirst } from "../../lib/coggins-plain.ts";
import { shotsFor } from "../../lib/shots-view.ts";
import { decidingCoggins } from "../../lib/vaccines.ts";
import { newestPapers } from "../../src/features/horse-health/domain/papers.ts";

const DAY = "2026-11-02", LATER = "2026-12-01";
const decides = (...tests) => decidingCoggins(tests, (t) => t[0], (t) => t[1]);

test("on one day a positive comes before a negative, in either order", () => {
  assert.equal(decides([DAY, "Negative"], [DAY, "Positive"])[1], "Positive");
  assert.equal(decides([DAY, "Positive"], [DAY, "Negative"])[1], "Positive");
  assert.equal(decides([DAY, "Negative"], [DAY, "not positive"])[1], "not positive", "one that isn't clear");
});
test("a later day still replaces an older one, and an empty one never hides a negative saved after it", () => {
  assert.equal(decides([LATER, "Negative"], [DAY, "Positive"])[1], "Negative");
  assert.equal(decides([DAY, "Negative"], [DAY, ""])[1], "Negative");
});
test("a test still at the lab doesn't hide a positive under it, even with a negative for that same older day", () => {
  assert.equal(decides([LATER, "Waiting"], [DAY, "Negative"], [DAY, "Positive"])[1], "Positive");
});
test("the health pages follow it", () => {
  const paper = (result) => ({ id: result, animalId: "h", kind: "coggins", date: DAY, expiresOn: null, result, lab: null, number: null, filePaths: [] });
  assert.equal(newestPapers([paper("Negative"), paper("Positive")]).get("h").coggins.result, "Positive");
  const shot = (result) => ({ horseId: "h", kind: "coggins", on: DAY, title: null, details: { result } });
  assert.equal(shotsFor("h", [shot("Negative"), shot("Positive")], LATER).coggins.status.state, "positive");
});
test("records of other kinds keep their places", () => {
  const rows = [["b", DAY, null], ["c", DAY, "Negative"], ["d", DAY, "Positive"], ["a", LATER, null]];
  assert.equal(positivesFirst(rows, (r) => r[1], (r) => r[2]).map((r) => r[0]).join(""), "adbc");
});
test("what could be a positive is read wide, but never a plain negative", () => {
  for (const said of ["Positive", "pos", "+", "Reactive", "positivo", "Not positive", "Positive, pending"]) assert.equal(mayBePositive(said), true, said);
  for (const said of ["Negative", "Non-reactive", "Unreactive", "", "Pending", null, 1]) assert.equal(mayBePositive(said), false, String(said));
});
