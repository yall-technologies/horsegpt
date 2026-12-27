import { test } from "node:test";
import assert from "node:assert/strict";
import { boxAt, openStays, sortHorseRows, walkOrder } from "../../lib/barn-map.ts";

const boxes = [{ id: "low", rect: { x: 0, y: 0, w: 1000, h: 1000 } }, { id: "top", rect: { x: 500, y: 500, w: 1000, h: 1000 } }];
const stay = (animalId, placeId, startsOn = "2026-12-01", endsOn = null) => ({ id: `${animalId}-${placeId}`, animalId, placeId, startsOn, endsOn });
const names = (rows) => rows.map((r) => r.name);

test("which box is under a point: the one on top, or none", () => {
  assert.equal(boxAt({ x: 100, y: 100 }, boxes), "low");
  assert.equal(boxAt({ x: 700, y: 700 }, boxes), "top");
  assert.equal(boxAt({ x: 1500, y: 1500 }, boxes), "top");
  assert.equal(boxAt({ x: 4000, y: 100 }, boxes), null);
});
test("a stay that ends today is over", () => {
  const today = "2026-12-26";
  const m = openStays([stay("a", "x", "2026-12-01", today), stay("b", "x", today, today), stay("b", "y", today)], today);
  assert.equal(m.has("a"), false);
  assert.equal(m.get("b").placeId, "y");
});
test("by stall: stall numbers in counting order, horses in no place last", () => {
  const places = [{ id: "ten", name: "Stall 10" }, { id: "two", name: "Stall 2" }];
  const turns = walkOrder(places, [stay("a", "ten"), stay("b", "two"), stay("c", "gone")], "2026-12-26");
  const rows = [{ animalId: "d", name: "Ash" }, { animalId: "a", name: "Blue" }, { animalId: "c", name: "Dot" }, { animalId: "b", name: "Rio" }];
  assert.deepEqual(names(sortHorseRows(rows, turns)), ["Rio", "Blue", "Ash", "Dot"]);
  assert.deepEqual(names(sortHorseRows(rows, null)), ["Ash", "Blue", "Dot", "Rio"]);
});
