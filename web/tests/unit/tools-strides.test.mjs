// Unit tests for the Tools area: strides, ground poles and jump course time.
// node --test tests/unit/tools-strides.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { strideCount, strideTable, groundPoles, metersToFeet, POLES_MOST } from "../../src/features/tools/domain/strides.ts";
import { courseTime } from "../../src/features/tools/domain/course.ts";

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test("strides: 12 ft stride plus 12 ft landing and take-off", () => {
  assert.equal(strideCount(24).strides, 1);
  assert.equal(strideCount(48).fit, "right"); assert.equal(strideCount(48).strides, 3);
  assert.equal(strideCount(45).fit, "short");
  assert.equal(strideCount(51).fit, "long");
  assert.equal(strideCount(54).fit, "between");
  assert.equal(strideCount(10).fit, "too_close");
  assert.equal(strideCount(41, "small_pony").strides, 3); // 9 × 3 + 12 = 39, 41 is 2 ft long
  assert.equal(strideCount(41, "small_pony").fit, "long");
  assert.equal(strideTable("horse")[0].ft, 24);
});

test("strides: the words use the member's units", () => {
  assert.match(strideCount(51).words, /3\.0 ft extra/);
  assert.match(strideCount(51, "horse", undefined, (ft) => `${(ft * 0.3048).toFixed(1)} m`).words, /0\.9 m extra/);
  near(metersToFeet(0.3048), 1);
});

test("ground poles: the row, and ponies closer together", () => {
  const r = groundPoles("trot", 4);
  assert.equal(r.low, 4); assert.equal(r.high, 4.75); assert.equal(r.rowLow, 12);
  assert.ok(groundPoles("trot", 4, "small_pony").low < r.low);
  assert.equal(groundPoles("trot", 1), null);
  assert.equal(groundPoles("trot", POLES_MOST + 1), null);
});

test("course time: length over speed, rounded up, limit twice that", () => {
  assert.deepEqual(courseTime(400, 350), { allowed: 69, limit: 138 });
  assert.deepEqual(courseTime(1200 * 0.3048, 1200 * 0.3048), { allowed: 60, limit: 120 });
  assert.equal(courseTime(0, 350), null);
});
