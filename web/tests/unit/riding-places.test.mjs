// Unit tests for the riding places pieces: cutting a day into rides, marker averaging, runs, drills and hidden zones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockStats, joinNext, moveCut, splitAt, suggestBlocks } from "../../src/features/riding-training/domain/split-track.ts";
import { averageFix } from "../../src/features/riding-training/domain/average-fix.ts";
import { findRuns, runKindOf } from "../../src/features/riding-training/domain/find-runs.ts";
import { findDrills } from "../../src/features/riding-training/domain/find-drills.ts";
import { cutZone, lineLength } from "../../src/features/riding-training/domain/route-line.ts";
import { distanceToLine } from "../../src/features/riding-training/domain/local-xy.ts";

const LAT = 40, LNG = -111;
const KY = 111_320, KX = KY * Math.cos((LAT * Math.PI) / 180);
const at = (x, y, t) => [LNG + x / KX, LAT + y / KY, t];

/** Walks a list of [x, y] corners at a speed, one point a second. */
function ride(corners, mps, start = 0, out = []) {
  let t = out.length ? out[out.length - 1][2] : start;
  if (!out.length) out.push(at(...corners[0], t));
  let [x, y] = corners[0], left = mps;
  for (let i = 1; i < corners.length; i++) {
    const [bx, by] = corners[i];
    for (let d = Math.hypot(bx - x, by - y); d >= left; d = Math.hypot(bx - x, by - y)) {
      x += ((bx - x) * left) / d; y += ((by - y) * left) / d; left = mps;
      out.push(at(x, y, (t += 1000)));
    }
    left -= Math.hypot(bx - x, by - y); x = bx; y = by;
  }
  return out;
}
const stand = (out, x, y, seconds) => { let t = out[out.length - 1][2]; for (let i = 0; i < seconds; i++) out.push(at(x + (i % 2), y, (t += 1000))); return out; };
const arc = (cx, cy, r, from, to, steps = 40) => Array.from({ length: steps + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
const RULES = { pauseMs: 300_000, places: [], outlierMph: 30 };

test("standing still past the pause cuts the day; a short stop does not", () => {
  const pts = ride([[0, 0], [300, 0]], 2);
  stand(pts, 300, 0, 400);
  ride([[300, 0], [300, 200]], 2, 0, pts);
  stand(pts, 300, 200, 60);
  ride([[300, 200], [0, 200]], 2, 0, pts);
  const blocks = suggestBlocks(pts, [], RULES);
  assert.equal(blocks.length, 2);
  assert.ok(blocks.every((b) => !b.driving));
  const second = blockStats(pts, blocks[1], [], RULES.pauseMs);
  assert.ok(Math.abs(second.distanceM - 500) < 60, String(second.distanceM));
});

test("a gap with no signal cuts, and faster than a horse is driving", () => {
  const pts = ride([[0, 0], [300, 0]], 2);
  ride([[300, 0], [2300, 0]], 25, 0, pts);
  ride([[2300, 0], [2300, 300]], 2, 0, pts);
  const last = pts[pts.length - 1];
  pts.push([last[0], last[1], last[2] + 900_000]);
  ride([[2300, 300], [2000, 300]], 2, 0, pts);
  const blocks = suggestBlocks(pts, [], RULES);
  assert.deepEqual(blocks.map((b) => b.driving), [false, true, false, false]);
});

test("going into and out of a saved place cuts", () => {
  const pts = ride([[0, 0], [1000, 0]], 2);
  const [lng, lat] = at(500, 0, 0);
  const blocks = suggestBlocks(pts, [], { ...RULES, places: [{ id: "a", lat, lng, radiusM: 75 }] });
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].to, blocks[1].from);
});

test("move a cut, join, and split at a time", () => {
  const pts = ride([[0, 0], [1200, 0]], 2);
  const two = [{ from: 0, to: 300, driving: false }, { from: 300, to: pts.length - 1, driving: false }];
  assert.equal(moveCut(two, pts, 0, -60_000)[0].to, 240);
  assert.equal(moveCut(two, pts, 0, 60_000)[1].from, 360);
  assert.equal(moveCut(two, pts, 0, -10_000_000)[0].to, 1);
  assert.deepEqual(joinNext(two, 0), [{ from: 0, to: pts.length - 1, driving: false }]);
  const three = splitAt(two, pts, 0, pts[100][2]);
  assert.deepEqual(three.map((b) => [b.from, b.to]), [[0, 100], [100, 300], [300, pts.length - 1]]);
  assert.equal(splitAt(two, pts, 0, pts[500][2]).length, 2);
});

test("averageFix waits for enough good readings and weighs the better ones", () => {
  const o = { samples: 3, ignoreM: 20 };
  const r = (lat, acc) => ({ lat, lng: LNG, acc });
  assert.equal(averageFix([r(40, 5), r(40, 5), r(50, 200)], o), null);
  const fix = averageFix([r(40, 4), r(40.0003, 12), r(99, 500), r(40, 4)], o);
  assert.equal(fix.samples, 3);
  assert.ok(fix.lat > 40 && fix.lat < 40.0001, String(fix.lat));
  assert.ok(fix.accuracyM > 4 && fix.accuracyM < 6);
});

const BARRELS = [[0, 0], [27, 0], [13.5, 29]];
const marks = (spots, word) => spots.map(([x, y], i) => { const [lng, lat] = at(x, y, 0); return { lng, lat, name: `${word} ${i + 1}` }; });
const cloverleaf = [[13.5, -30], ...arc(0, 0, 3, -60, 300), ...arc(27, 0, 3, 240, -120), ...arc(13.5, 29, 3, 250, -30), [13.5, -30]];

test("a barrel run is found with its closest distances", () => {
  const runs = findRuns(ride(cloverleaf, 6), marks(BARRELS, "Barrel"), "barrels");
  assert.equal(runs.length, 1);
  assert.deepEqual(runs[0].order, [0, 1, 2]);
  assert.ok(runs[0].seconds > 15 && runs[0].seconds < 60, String(runs[0].seconds));
  assert.ok(runs[0].closestM.every((m) => m > 1.5 && m < 4.5), runs[0].closestM.join());
});

test("walking the pattern, or riding past without going round, is not a run", () => {
  assert.equal(findRuns(ride(cloverleaf, 1.5), marks(BARRELS, "Barrel"), "barrels").length, 0);
  assert.equal(findRuns(ride([[-20, 0], [27, 0], [13.5, 29], [13.5, 60]], 6), marks(BARRELS, "Barrel"), "barrels").length, 0);
});

test("poles count when all are passed in order", () => {
  const poles = [0, 1, 2, 3, 4, 5].map((i) => [0, i * 6.4]);
  assert.equal(findRuns(ride([[2, -20], [2, 50]], 6), marks(poles, "Pole"), "poles").length, 1);
  assert.equal(findRuns(ride([[2, -20], [2, 12]], 6), marks(poles, "Pole"), "poles").length, 0);
  assert.equal(runKindOf("cloverleaf"), "barrels");
  assert.equal(runKindOf("dressage"), null);
});

const shapes = (corners) => findDrills(ride(corners, 4)).map((d) => d.shape);

test("drills: circle, figure eight, serpentine and straight line", () => {
  assert.deepEqual(shapes(arc(0, 0, 12, 0, 400, 90)), ["circle"]);
  assert.deepEqual(shapes([...arc(0, 0, 12, 180, 540, 90), ...arc(-24, 0, 12, 0, -360, 90)]), ["figure8"]);
  assert.deepEqual(shapes([...arc(0, 0, 10, 180, 0), ...arc(20, 0, 10, 180, 360), ...arc(40, 0, 10, 180, 0), ...arc(60, 0, 10, 180, 360)]), ["serpentine"]);
  assert.deepEqual(shapes([[0, 0], [150, 0]]), ["straight"]);
});

test("drills: half a circle or a short wander is not guessed at", () => {
  assert.deepEqual(shapes(arc(0, 0, 12, 0, 180)), []);
  assert.deepEqual(shapes([[0, 0], [20, 0], [20, 15], [40, 20]]), []);
});

test("the hidden zone is cut from a line, and distance to a line", () => {
  const line = ride([[0, 0], [500, 0]], 5);
  const [lng, lat] = at(0, 0, 0);
  const cut = cutZone(line, { lat, lng, m: 100 });
  assert.ok(cut.length < line.length && lineLength(cut) < 405 && lineLength(cut) > 390);
  assert.equal(cutZone(line, null).length, line.length);
  assert.ok(Math.abs(distanceToLine(at(250, 40, 0), [at(0, 0, 0), at(500, 0, 0)]) - 40) < 1);
});
