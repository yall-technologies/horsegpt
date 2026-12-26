// Unit tests for the riding helpers (GPS stats, gaits, streaks, goals, badges, fall detection).  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  G, STILL_MS, badges, cleanRoute, dayStreak, fallStep, gaitFor, goalProgress, haversine, newFallState, rideStats, thinRoute, weekStreak,
} from "../../src/features/riding-training/domain/ride-core.ts";

test("haversine: 0.001° of latitude is about 111 m", () => {
  const d = haversine([-111, 40], [-111, 40.001]);
  assert.ok(d > 110 && d < 112, String(d));
});

test("gait bands", () => {
  assert.equal(gaitFor(0.1), "stand");
  assert.equal(gaitFor(1.5), "walk");
  assert.equal(gaitFor(3.5), "trot");
  assert.equal(gaitFor(6), "canter");
  assert.equal(gaitFor(9), "gallop");
});

test("rideStats: distance, gaits, glitches and pauses", () => {
  const pts = [];
  let t = 0, lat = 40;
  for (let i = 0; i < 10; i++) { pts.push([-111, lat, t]); lat += 0.00001 * 1.5; t += 1000; } // ~1.67 m/s walk
  pts.push([-111, lat + 0.01, t + 1000]); // 1 km jump in 1 s: a glitch
  const s = rideStats(pts);
  assert.ok(s.distanceM > 14 && s.distanceM < 16, String(s.distanceM));
  assert.equal(s.gaits.walk_s, 9);
  assert.equal(s.gaits.gallop_s, 0);
  const paused = rideStats(pts.slice(0, 10), [5]);
  assert.ok(paused.distanceM < s.distanceM);
});

test("cleanRoute and thinRoute keep it valid and small", () => {
  assert.equal(cleanRoute({ coordinates: [[500, 1, 1]] }), null);
  const many = Array.from({ length: 20000 }, (_, i) => [-111 + i * 1e-6, 40, i * 1000]);
  const r = cleanRoute({ type: "LineString", coordinates: many });
  assert.equal(r.coordinates.length, 6000);
  assert.ok(JSON.stringify(r).length < 500_000);
  assert.deepEqual(thinRoute([[1.23456789, 2.3456789, 3.4]]), [[1.234568, 2.345679, 3]]);
});

test("streaks", () => {
  const L = (d, kind = "ride") => ({ on_date: d, kind, minutes: 30, distance_m: null, run_time_ms: null });
  const logs = [L("2026-12-16"), L("2026-12-15"), L("2026-12-14"), L("2026-12-12"), L("2026-12-11", "rest")];
  assert.equal(dayStreak(logs, "2026-12-16"), 3);
  assert.equal(dayStreak(logs, "2026-12-17"), 3); // today not ridden yet
  assert.equal(dayStreak(logs, "2026-12-18"), 0);
  assert.equal(weekStreak(logs, "2026-12-16"), 2); // Dec 14 week and Dec 7 week
});

test("goal progress and badges", () => {
  const L = (d, extra = {}) => ({ on_date: d, kind: "ride", minutes: 30, distance_m: 5000, run_time_ms: null, animal_id: null, ...extra });
  const logs = [L("2026-12-14"), L("2026-12-15"), L("2026-12-01", { run_time_ms: 16_200 })];
  const g = (kind, target) => ({ kind, target, animal_id: null, starts_on: "2026-11-01", done_at: null });
  assert.equal(goalProgress(g("rides_per_week", 3), logs, "2026-12-16").words, "2 of 3 this week");
  assert.equal(goalProgress(g("minutes_per_week", 120), logs, "2026-12-16").pct, 50);
  assert.equal(goalProgress(g("run_time", 16.5), logs, "2026-12-16").met, true);
  assert.equal(goalProgress(g("distance_month", 30000), logs, "2026-12-16", "metric").pct, 50);
  assert.equal(goalProgress(g("custom", null), logs, "2026-12-16"), null);
  const b = Object.fromEntries(badges(logs, 1).map((x) => [x.key, x.earned]));
  assert.equal(b.first, true);
  assert.equal(b.ten, false);
  assert.equal(b.goal, true);
});

test("fall detection: hard hit then 30 s still asks; getting up doesn't", () => {
  const s = newFallState();
  assert.equal(fallStep(s, 4 * G, 0), false);
  let fired = false;
  for (let t = 100; t <= STILL_MS + 200; t += 100) fired = fallStep(s, G, t) || fired;
  assert.equal(fired, true);
  const s2 = newFallState();
  fallStep(s2, 4 * G, 0);
  let f2 = false;
  for (let t = 100; t <= 40_000; t += 100) f2 = fallStep(s2, t % 600 < 300 ? 1.4 * G : 0.7 * G, t) || f2; // walking around
  assert.equal(f2, false);
});
