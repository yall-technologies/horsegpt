import test from "node:test";
import assert from "node:assert/strict";
import { fieldState, grassDays, hayDays, hayOnHand, lotTons, workDays } from "../../src/features/hayfield/domain/grass.ts";
import { acresOf, cornersOf, feetBetween } from "../../src/core/map/shape.ts";
import { addDays } from "../../lib/care-dates.ts";

const RULES = { lbInch: 200, leaveIn: 3, usePct: 50, intakePct: 2, horseLb: 1100 };
const lot = (x) => ({ status: "stored", tons: null, bales: null, bale_lb: null, gone_on: null, ...x });

test("days of grass: 10 acres at 8 inches feeds 5 horses 45 days", () => {
  // 10 acres x 5 inches x 200 lb x half = 5,000 lb; 5 horses x 22 lb = 110 lb a day
  assert.equal(grassDays({ acres: 10, heightIn: 8, head: 5, lb: null }, RULES), 45);
  assert.equal(grassDays({ acres: 10, heightIn: 2, head: 5, lb: null }, RULES), 0);
  assert.equal(grassDays({ acres: null, heightIn: 8, head: 5, lb: null }, RULES), null);
  assert.equal(grassDays({ acres: 10, heightIn: null, head: 5, lb: null }, RULES), null);
});
test("a field rests after the animals come off, and a label's days hold", () => {
  const today = "2026-05-20";
  const s = fieldState([{ in_on: "2026-05-01", out_on: "2026-05-10" }], [{ done_on: "2026-05-15", keep_off_until: "2026-05-29", hay_wait_until: "2026-05-18" }], 28, today, addDays);
  assert.deepEqual(s, { on: false, restUntil: "2026-06-07", keepOff: "2026-05-29", hayWait: null });
  assert.equal(fieldState([{ in_on: "2026-05-18", out_on: null }], [], 28, today, addDays).on, true);
  // A planned spray hasn't happened, so it holds nothing back yet.
  assert.equal(fieldState([], [{ done_on: null, keep_off_until: "2026-06-29", hay_wait_until: null }], 28, today, addDays).keepOff, null);
  assert.equal(fieldState([{ in_on: "2026-04-01", out_on: "2026-04-02" }], [], 28, today, addDays).restUntil, null);
});
test("hay on hand counts stored hay only, and says how many lots have no weight", () => {
  assert.equal(lotTons(lot({ bales: 100, bale_lb: 60 })), 3);
  assert.deepEqual(hayOnHand([lot({ tons: 2 }), lot({ bales: 100, bale_lb: 60 }), lot({}), lot({ tons: 9, gone_on: "2026-01-01" }), lot({ status: "cut", tons: 5 })]), { tons: 5, unknown: 1, lots: 3 });
  assert.equal(hayDays(5.5, 10, RULES), 50);
  assert.equal(hayDays(5, 0, RULES), null);
});
test("spray and cut days: wind, rain, and never a yes without enough forecast", () => {
  const days = [[8, 5], [2, 5], [18, 10], [8, 60], [8, 0]].map(([windMph, rainPct], i) => ({ date: `2026-05-0${i + 1}`, windMph, rainPct }));
  const out = workDays(days, { windLow: 3, windHigh: 10, rainPct: 20, dryDays: 3 });
  assert.deepEqual(out.map((d) => d.spray), ["ok", "still", "windy", "rain", "ok"]);
  assert.deepEqual(out.map((d) => d.cut), ["ok", "rain", "rain", "rain", "unknown"]);
  assert.equal(workDays([{ date: "2026-05-01", windMph: null, rainPct: 0 }], { windLow: 3, windHigh: 10, rainPct: 20, dryDays: 1 })[0].spray, "unknown");
});
test("land is measured on a round earth, and a bad shape is no shape", () => {
  // One minute of latitude is about 6,076 feet; a 0.01 degree square at 32 north is about 259 acres.
  assert.ok(Math.abs(feetBetween([-97, 32], [-97, 32 + 1 / 60]) - 6080) < 20);
  assert.ok(Math.abs(acresOf([[-97, 32], [-96.99, 32], [-96.99, 32.01], [-97, 32.01]]) - 259) < 2);
  assert.deepEqual(cornersOf({ corners: [[0, 0], [1, 1]] }), []);
  assert.deepEqual(cornersOf({ corners: [[0, 0], [1, 1], [500, 2]] }), []);
  assert.deepEqual(cornersOf(null), []);
});
