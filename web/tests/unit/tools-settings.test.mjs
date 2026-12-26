// Unit tests for the Tools area: Admin settings over the published start values, and the units helpers.
// node --test tests/unit/tools-settings.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeToolsRules, numberList, placeBands, TOOLS_DEFAULTS } from "../../src/features/tools/config/tools-defaults.ts";
import { formatWeight, formatDistance, formatSpeed, formatHeight, formatLength, unitsOr, lbToKg } from "../../lib/units-system.ts";

test("live rows replace the start values", () => {
  const r = mergeToolsRules([
    { key: "tools_hay_usual_pct", value: 2.25 }, { key: "tools_water_rest", value: "1, 0.5" },
    { key: "tools_default_units", value: "metric" }, { key: "gestation_days", value: 342 }, { key: "tools_stride_horse_ft", value: 11 },
  ]);
  assert.equal(r.hay.usual, 2.25); assert.deepEqual(r.water.rest, { low: 0.5, high: 1 });
  assert.equal(r.defaultUnits, "metric"); assert.equal(r.foaling.due, 342); assert.equal(r.strides.ft.horse, 11);
});

test("odd rows fall back to the start values", () => {
  const r = mergeToolsRules([
    { key: "tools_hay_usual_pct", value: 40 }, { key: "tools_hay_min_pct", value: "2" }, { key: "tools_water_rest", value: "1" },
    { key: "tools_default_units", value: "stone" }, { key: "tools_nbha_share_3d", value: "50, 50, 50" }, { key: "tools_nbha_places_3d", value: "10 = 90" },
  ]);
  assert.deepEqual(r, TOOLS_DEFAULTS);
});

test("lists and place bands are read strictly", () => {
  assert.deepEqual(numberList("0.6, 0.8", { count: 2, min: 0.1, max: 10 }), [0.6, 0.8]);
  assert.equal(numberList("0.6,", { count: 2, min: 0.1, max: 10 }), null);
  assert.equal(placeBands("10 = 100; 5 = 100; more = 100"), null);
  assert.equal(placeBands("10 = 100; more = 60, 40").length, 2);
});

test("units helpers format for US and metric", () => {
  assert.equal(formatWeight(1000, "us"), "1,000 lb");
  assert.equal(formatWeight(1000, "metric"), "454 kg");
  assert.ok(Math.abs(lbToKg(1) - 0.45359237) < 1e-9);
  assert.equal(formatDistance(1609.344, "us"), "1 mi");
  assert.equal(formatDistance(5000, "metric"), "5 km");
  assert.equal(formatSpeed(10, "metric"), "36 km/h");
  assert.equal(formatSpeed(10, "us"), "22.4 mph");
  assert.equal(formatLength(3.048, "us"), "10 ft");
  assert.match(formatHeight(62, "metric"), /^157 cm \(15\.2 hands\)$/);
  assert.equal(unitsOr("metric"), "metric"); assert.equal(unitsOr("x"), "us");
});
