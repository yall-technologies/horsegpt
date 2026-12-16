import { test } from "node:test";
import assert from "node:assert/strict";
import { clampRect, autoLayout, currentStays, flagsByHorse, turnoutConflicts, barSpan, restTarget, withRestTarget, stripRest, pastureRest, groupsOn, MAP_MAX } from "../../lib/barn-map.ts";

const horses = [{ id: "a", name: "Dash", sex: "gelding" }, { id: "b", name: "Rio", sex: "mare" }, { id: "c", name: "Rex", sex: "stallion" }];
const g = (o) => ({ id: "g1", name: "Morning", placeId: "p1", days: [1, 2, 3], outAt: "08:00:00", inAt: "12:00:00", animalIds: [], notes: null, ...o });
const places = [{ id: "p1", name: "North pasture", capacity: 2 }];

test("map rectangles stay on the map", () => {
  assert.deepEqual(clampRect({ x: 9900, y: -5, w: 800, h: 900 }), { x: 9200, y: 0, w: 800, h: 900 });
  assert.ok(clampRect({ x: 0, y: 0, w: 99999, h: 1 }).w <= MAP_MAX);
});
test("auto layout keeps saved spots and places the rest without overlap", () => {
  const spots = autoLayout([{ id: "1", name: "s", kind: "stall", capacity: 1, notes: null, rect: { x: 1, y: 2, w: 800, h: 900 } }, { id: "2", name: "t", kind: "stall", capacity: 1, notes: null, rect: null }, { id: "3", name: "p", kind: "pasture", capacity: 4, notes: null, rect: null }]);
  assert.deepEqual(spots.get("1"), { x: 1, y: 2, w: 800, h: 900 });
  const a = spots.get("2"), b = spots.get("3");
  assert.ok(a.x + a.w <= b.x || b.y >= a.y + a.h);
});
test("who is where now: newest stay that covers today", () => {
  const m = currentStays([{ id: "1", placeId: "x", animalId: "a", startsOn: "2026-01-01", endsOn: "2026-12-01" }, { id: "2", placeId: "y", animalId: "a", startsOn: "2026-12-02", endsOn: null }, { id: "3", placeId: "z", animalId: "b", startsOn: "2026-12-20", endsOn: null }], "2026-12-16");
  assert.equal(m.get("a").placeId, "y"); assert.equal(m.has("b"), false);
});
test("flags: newest record wins, empty clears", () => {
  const f = flagsByHorse([{ animalId: "a", date: "2026-11-01", createdAt: "1", flags: ["kicker"] }, { animalId: "a", date: "2026-12-01", createdAt: "1", flags: [] }, { animalId: "b", date: "2026-12-01", createdAt: "1", flags: ["in_season", "nonsense"] }]);
  assert.deepEqual(f.get("a"), []); assert.deepEqual(f.get("b"), ["in_season"]);
});
test("conflicts: kicker, stallion, in season, capacity, double booking, same place at once", () => {
  const flags = new Map([["a", ["kicker"]], ["b", ["in_season"]]]);
  const c = turnoutConflicts([g({ animalIds: ["a", "b", "c"] })], places, horses, flags);
  const t = c.map((x) => x.text).join("|");
  assert.match(t, /Dash kicks other horses/); assert.match(t, /Rex is a stallion/); assert.match(t, /Rio is in season/); assert.match(t, /3 horses in this group, but North pasture has room for 2/);
  assert.equal(c.find((x) => /Rio is in season/.test(x.text)).level, "warn");
  assert.equal(turnoutConflicts([g({ animalIds: ["a"] })], places, horses, flags).length, 0);
  const two = turnoutConflicts([g({ id: "1", animalIds: ["a", "b"] }), g({ id: "2", name: "Late", outAt: "11:00:00", inAt: "15:00:00", animalIds: ["a"] })], places, horses, new Map());
  assert.ok(two.some((x) => /Dash is in both/.test(x.text)));
  assert.ok(two.some((x) => /both in North pasture at once: 2 horses, room for 2/.test(x.text) === false && /both in North pasture at the same time/.test(x.text)));
  const none = turnoutConflicts([g({ id: "1", animalIds: ["a"] }), g({ id: "2", outAt: "13:00:00", inAt: "15:00:00", animalIds: ["b"] })], places, horses, new Map());
  assert.equal(none.length, 0);
  const diffDay = turnoutConflicts([g({ id: "1", days: [1], animalIds: ["a"] }), g({ id: "2", days: [2], animalIds: ["a"] })], places, horses, new Map());
  assert.equal(diffDay.length, 0);
});
test("timeline bars and day filter", () => {
  const b = barSpan(g({ outAt: "08:00:00", inAt: "13:00:00" }), 5, 21);
  assert.equal(Math.round(b.left), 19); assert.equal(Math.round(b.width), 31);
  assert.equal(barSpan(g({ outAt: null }), 5, 21), null);
  assert.deepEqual(groupsOn([g({ id: "x", days: [0] }), g({ id: "y", days: [1] })], 1).map((x) => x.id), ["y"]);
});
test("rest target lives in the notes in plain words", () => {
  assert.equal(restTarget("Shade trees.\nRest days: 28"), 28); assert.equal(restTarget("none"), null);
  assert.equal(withRestTarget("Shade trees.\nRest days: 28", 14), "Shade trees.\nRest days: 14");
  assert.equal(withRestTarget("Shade trees.", null), "Shade trees."); assert.equal(stripRest("Shade.\nRest days: 9"), "Shade.");
});
test("pasture rest: in use, resting for N days, ready when past the barn's own target", () => {
  const p = { id: "p1", notes: "Rest days: 21" };
  const used = (end) => [{ id: "1", placeId: "p1", animalId: "a", startsOn: "2026-10-01", endsOn: end }];
  assert.equal(pastureRest(p, used(null), [], "2026-12-16").state, "in_use");
  const r = pastureRest(p, used("2026-12-01"), [], "2026-12-16");
  assert.deepEqual([r.state, r.restDays, r.ready], ["resting", 15, false]);
  assert.equal(pastureRest(p, used("2026-11-01"), [], "2026-12-16").ready, true);
  assert.equal(pastureRest({ id: "p1", notes: null }, used("2026-11-01"), [], "2026-12-16").ready, false);
  assert.equal(pastureRest(p, [], [], "2026-12-16").state, "never");
  assert.equal(pastureRest(p, [], [g({ animalIds: ["a"] })], "2026-12-16").state, "in_use");
});
