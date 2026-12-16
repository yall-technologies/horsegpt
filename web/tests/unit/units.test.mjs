// Units: conversions, hands notation and rewriting measurements typed in free text.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  asUnits, convertText, findMeasurements, formatDistance, formatHeight, formatTemp, formatWeight, fToC, handsToInches, inchesToHands, kgToLb, lbToKg, METRIC_UNITS, US_UNITS,
} from "../../lib/units.ts";

test("basic conversions", () => {
  assert.ok(Math.abs(lbToKg(1100) - 498.95) < 0.01);
  assert.ok(Math.abs(kgToLb(500) - 1102.31) < 0.01);
  assert.equal(fToC(212), 100);
  assert.equal(Math.round(fToC(101.5) * 10) / 10, 38.6);
});

test("hands: the digit after the point is inches", () => {
  assert.equal(handsToInches("15.2"), 62);
  assert.equal(handsToInches(16), 64);
  assert.equal(handsToInches("15.5"), null);
  assert.equal(inchesToHands(62), "15.2");
  assert.equal(inchesToHands(59.9), "15.0");
  assert.equal(formatHeight(62, "cm"), "157 cm");
  assert.equal(formatHeight(62, "hh"), "15.2 hh");
});

test("formatting", () => {
  assert.equal(formatWeight(1150, "lb"), "1,150 lb");
  assert.equal(formatWeight(1150, "kg"), "522 kg");
  assert.equal(formatTemp(99.5, "F"), "99.5 °F");
  assert.equal(formatTemp(99.5, "C"), "37.5 °C");
  assert.equal(formatDistance(12, "km"), "19 km");
  assert.equal(formatDistance(3, "km"), "4.8 km");
});

test("units from saved settings fall back to US units", () => {
  assert.deepEqual(asUnits(null), US_UNITS);
  assert.deepEqual(asUnits({ weight: "kg", height: "cm", distance: "km", temp: "C" }), METRIC_UNITS);
  assert.deepEqual(asUnits({ weight: "stone" }), US_UNITS);
});

test("finds measurements in free text", () => {
  const hits = findMeasurements("Weighed 1,150 lb, temp 99.8 °F, 15.2 hh, hauled 120 miles");
  assert.deepEqual(hits.map((h) => [h.kind, h.value, h.unit]), [["weight", 1150, "lb"], ["temp", 99.8, "F"], ["height", 15.2, "hh"], ["distance", 120, "mi"]]);
});

test("rewrites free text into the member's units and leaves the rest alone", () => {
  assert.equal(convertText("Weighed 1,150 lb today", METRIC_UNITS), "Weighed 522 kg today");
  assert.equal(convertText("Temp 101.5 °F, call vet", METRIC_UNITS), "Temp 38.6 °C, call vet");
  assert.equal(convertText("2 flakes, 1 lb", METRIC_UNITS), "2 flakes, 0.5 kg");
  assert.equal(convertText("Stands 15.2 hh", METRIC_UNITS), "Stands 157 cm");
  assert.equal(convertText("Weighed 500 kg", US_UNITS), "Weighed 1,102 lb");
  assert.equal(convertText("Negative", METRIC_UNITS), "Negative");
  assert.equal(convertText("1,150 lb", US_UNITS), "1,150 lb");
  assert.equal(convertText("Pounds of fun", METRIC_UNITS), "Pounds of fun");
});
