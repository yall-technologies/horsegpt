// Vital signs: normal-range checks, what we save from typed numbers, chart geometry and weight change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkVital, chartGeometry, readEntered, series, tempToF, toReading, weightChange } from "../../lib/vitals.ts";

test("normal resting values for an adult horse", () => {
  assert.equal(checkVital("temp", 100.2).status, "normal");
  assert.equal(checkVital("temp", 99).status, "normal");
  assert.equal(checkVital("temp", 101.5).status, "normal");
  assert.equal(checkVital("pulse", 36).status, "normal");
  assert.equal(checkVital("resp", 12).status, "normal");
  assert.equal(checkVital("bcs", 5).status, "normal");
});

test("a little off is high or low, far off says call the vet", () => {
  assert.equal(checkVital("temp", 102).status, "high");
  assert.equal(checkVital("temp", 98.5).status, "low");
  const hot = checkVital("temp", 103.4);
  assert.equal(hot.status, "urgent");
  assert.match(hot.words, /Call your vet now/);
  assert.equal(checkVital("pulse", 48).status, "high");
  assert.equal(checkVital("pulse", 64).status, "urgent");
  assert.equal(checkVital("resp", 20).status, "high");
  assert.equal(checkVital("bcs", 3).status, "low");
  assert.equal(checkVital("bcs", 7).status, "high");
  assert.equal(checkVital("bcs", 9).status, "urgent");
});

test("weight has no range and bad input is not a reading", () => {
  assert.equal(checkVital("weight", 1100).status, "none");
  assert.equal(checkVital("pulse", Number.NaN).status, "none");
});

test("typed numbers: °C is read as °C, kg as kg, saved in °F and lb", () => {
  assert.equal(tempToF(38, null), 100.4);
  assert.equal(tempToF(100.4, null), 100.4);
  assert.equal(tempToF(38, "F"), 38);
  const r = readEntered({ temp: 38, tempUnit: "C", weight: 500, weightUnit: "kg", pulse: 36.4, bcs: 5.3, note: " ok " });
  assert.ok(r.ok);
  assert.equal(r.details.temp_f, 100.4);
  assert.equal(r.details.weight_lb, 1102.3);
  assert.equal(r.details.pulse, 36);
  assert.equal(r.details.bcs, 5.5);
  assert.equal(r.details.note, "ok");
});

test("refuses numbers that cannot be right, and an empty form", () => {
  assert.equal(readEntered({ temp: 20, tempUnit: "F" }).ok, false);
  assert.equal(readEntered({ pulse: 400 }).ok, false);
  assert.equal(readEntered({ bcs: 12 }).ok, false);
  assert.equal(readEntered({ weight: 20 }).ok, false);
  const none = readEntered({ note: "hi" });
  assert.equal(none.ok, false);
  assert.match(none.error, /at least one number/);
});

test("records become readings, then one series, oldest first", () => {
  assert.equal(toReading("a", "2026-01-01", { note: "x" }), null);
  const rs = [
    toReading("b", "2026-03-01", { temp_f: 100.8, weight_lb: 1120 }),
    toReading("a", "2026-01-01", { temp_f: 99.9, pulse: 34 }),
    toReading("c", "2026-02-01", { weight_lb: "1100" }),
  ];
  assert.deepEqual(series(rs, "temp").map((p) => p.value), [99.9, 100.8]);
  assert.deepEqual(series(rs, "weight").map((p) => p.id), ["c", "b"]);
  assert.equal(series(rs, "resp").length, 0);
});

test("chart geometry keeps the normal band in view and spreads dates", () => {
  const pts = series([toReading("a", "2026-01-01", { temp_f: 100 }), toReading("b", "2026-01-11", { temp_f: 104 })], "temp");
  const g = chartGeometry(pts, "temp", 600, 200);
  assert.ok(g.band && g.band.y1 < g.band.y2);
  assert.ok(g.points[0].x < g.points[1].x);
  assert.ok(g.points[1].y < g.points[0].y, "higher value is higher on screen");
  assert.ok(g.points.every((p) => p.y >= 0 && p.y <= 200 && p.x >= 0 && p.x <= 600));
  const one = chartGeometry(series([toReading("a", "2026-01-01", { weight_lb: 1000 })], "weight"), "weight");
  assert.equal(one.band, null);
  assert.ok(Number.isFinite(one.points[0].x) && Number.isFinite(one.points[0].y));
});

test("weight change in plain words", () => {
  assert.equal(weightChange([{ date: "2026-01-01", value: 1000, id: "a" }]), null);
  const up = weightChange([{ date: "2026-01-01", value: 1000, id: "a" }, { date: "2026-02-01", value: 1070, id: "b" }]);
  assert.equal(up.lb, 70);
  assert.match(up.words, /Up 70 lb \(7%\)/);
  assert.match(up.words, /mention it to your vet/);
  const small = weightChange([{ date: "2026-01-01", value: 1000, id: "a" }, { date: "2026-02-01", value: 990, id: "b" }]);
  assert.match(small.words, /Down 10 lb/);
  assert.doesNotMatch(small.words, /vet/);
});
