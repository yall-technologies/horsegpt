// A positive Coggins takes next year's routine test off the due lists.   node --test tests/unit/coggins-due.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { positiveHorses, withoutOldCoggins } from "../../lib/coggins-due.ts";

const item = (o) => ({ animalId: "h", area: "travel", kind: "due", title: "Coggins test", sourceKind: "care_record", ...o });
test("the newest answer decides, for each horse on its own", () => {
  const got = positiveHorses([{ horseId: "h", on: "2026-12-31", result: "Positive" }, { horseId: "h", on: "2026-12-02", result: "Negative" }, { horseId: "ok", on: "2026-12-31", result: "Negative" }, { horseId: "ok", on: "2026-01-02", result: "Positive" }]);
  assert.deepEqual([...got], ["h"]);
});
test("only the date a saved record wrote goes: a booked retest, other care and other horses stay", () => {
  const items = [item({}), item({ sourceKind: null, title: "Coggins retest" }), item({ title: "Rabies", area: "vaccines" }), item({ animalId: "ok" }), item({ animalId: null })];
  assert.deepEqual(withoutOldCoggins(items, new Set(["h"])), items.slice(1));
  assert.deepEqual(withoutOldCoggins(items, new Set()), items);
});
