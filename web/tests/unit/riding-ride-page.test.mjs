// The ride page's pure parts: gait edits, replay, compare, heart zones, GPX in and out, and merging two rides.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkGaitEdit, GAIT_SLACK_S, shownGaits } from "../../src/features/riding-training/domain/gait-edit.ts";
import { atMs, REPLAY_SPEEDS } from "../../src/features/riding-training/domain/replay.ts";
import { compareRides } from "../../src/features/riding-training/domain/compare.ts";
import { heartZones, readBeats } from "../../src/features/riding-training/domain/heart.ts";
import { buildGpx, contentUuid, parseGpx } from "../../src/features/riding-training/domain/gpx.ts";
import { mergeBlock, mergeRides } from "../../src/features/riding-training/domain/merge-rides.ts";
import { climbWords, compareWords, weatherWords } from "../../src/features/riding-training/domain/ride-show.ts";

const T = Date.UTC(2026, 0, 5, 15);
const gaits = { walk_s: 60, trot_s: 30, canter_s: 0, gallop_s: 0, stand_s: 5 };

test("gait edit: whole seconds, not longer than the ride, standing time kept", () => {
  const ok = checkGaitEdit({ walk_s: 300, trot_s: 200, canter_s: 100, gallop_s: 0 }, 10, gaits);
  assert.equal(ok.ok, true);
  assert.equal(ok.gaits.stand_s, 5);
  assert.equal(checkGaitEdit({ walk_s: 600 + GAIT_SLACK_S, trot_s: 0, canter_s: 0, gallop_s: 0 }, 10, null).ok, true);
  assert.equal(checkGaitEdit({ walk_s: 601 + GAIT_SLACK_S, trot_s: 0, canter_s: 0, gallop_s: 0 }, 10, null).ok, false);
  for (const bad of [-1, 1.5, NaN, undefined]) assert.equal(checkGaitEdit({ walk_s: bad, trot_s: 0, canter_s: 0, gallop_s: 0 }, 10, null).ok, false, String(bad));
  assert.equal(shownGaits({ gaits, gait_edit: null }), gaits);
  assert.equal(shownGaits({ gaits, gait_edit: ok.gaits }), ok.gaits);
});

test("replay: place, speed and gait at a moment; a long gap reads as standing", () => {
  const pts = [[-111, 40, T], [-111, 40.0001, T + 10_000], [-111, 40.0002, T + 200_000]];
  const mid = atMs(pts, 5_000);
  assert.ok(Math.abs(mid.at[1] - 40.00005) < 1e-7);
  assert.ok(mid.mps > 1 && mid.mps < 1.2);
  assert.equal(mid.gait, "walk");
  assert.equal(atMs(pts, 100_000).gait, "stand");
  assert.equal(atMs(pts, 100_000).at[1], 40.0001);
  assert.equal(atMs(pts, -5).at[1], 40);
  assert.equal(atMs(pts, 9e9).at[1], 40.0002);
  assert.equal(atMs([], 0), null);
  assert.deepEqual([...REPLAY_SPEEDS], [1, 10, 30]);
});

test("compare: both sides, rows neither has are left out, plain words", () => {
  const a = { distance_m: 1609.344, minutes: 30, avg_speed_mps: 2, max_speed_mps: 4, climb_m: null, gaits };
  const rows = compareRides(a, { ...a, distance_m: null, gaits: null });
  assert.deepEqual(rows.find((r) => r.label === "Distance"), { label: "Distance", kind: "distance", a: 1609.344, b: null });
  assert.equal(rows.some((r) => r.label === "Climb"), false);
  assert.equal(compareWords("distance", null, "us"), "Not recorded");
  assert.equal(compareWords("seconds", 90, "us"), "1:30");
  assert.equal(climbWords(10, "us"), "33 ft");
  assert.equal(weatherWords({ temp_c: 20, wind_mps: 5, words: "Clear" }, "metric"), "Clear, 20°C, wind 18 km/h");
});

test("heart: bad readings skipped, time split by share of the horse's highest", () => {
  const beats = readBeats([[0, 100], [10_000, 190], { t: 20_000, bpm: 150 }, [30_000, 9999], "x", [200_000, 150]]);
  assert.equal(beats.length, 4);
  const zones = heartZones(beats, 200);
  assert.equal(zones[0].ms, 10_000);
  assert.equal(zones[4].ms, 10_000);
  assert.equal(zones.reduce((s, z) => s + z.ms, 0), 20_000);
});

test("gpx: what we write we can read back, with heights, pauses and heart rate", () => {
  const pts = [[-111.6585, 40.2338, T, 1400], [-111.6585, 40.2339, T + 5_000, 1402], [-111.6585, 40.234, T + 900_000]];
  const xml = buildGpx("Ride <1> & more", pts, [{ t: T + 5_100, bpm: 120 }]);
  const read = parseGpx(xml);
  assert.equal(read.ok, true);
  assert.deepEqual(read.ride.points, pts);
  assert.deepEqual(read.ride.breaks, [2]);
  assert.deepEqual(read.ride.beats, [{ t: T + 5_000, bpm: 120 }]);
});

test("gpx: entities, other files and points without times are refused", () => {
  const pt = (extra) => `<trkpt lat="40" lon="-111">${extra}</trkpt>`;
  const file = (body) => `<?xml version="1.0"?><gpx><trk><trkseg>${body}</trkseg></trk></gpx>`;
  assert.equal(parseGpx(`<!DOCTYPE gpx [<!ENTITY a "b">]>${file("")}`).ok, false);
  assert.equal(parseGpx("<html></html>").ok, false);
  assert.equal(parseGpx("<gpx><trk").ok, false);
  const untimed = parseGpx(file(pt("") + pt("")));
  assert.equal(untimed.ok, false);
  assert.match(untimed.message, /no time/);
  assert.match(parseGpx(file('<trkpt lat="40" lon="-111"/>')).message, /no time/);
  assert.equal(parseGpx(file("")).ok, false);
  const commented = parseGpx(file(`<!-- <trkpt> -->${pt("<time>2026-01-05T15:00:00Z</time>")}${pt("<time>2026-01-05T15:00:05Z</time>")}`));
  assert.equal(commented.ride.points.length, 2);
});

test("the same content gives the same uuid", async () => {
  const a = await contentUuid("one"), b = await contentUuid("one"), c = await contentUuid("two");
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

const ride = (at, extra = {}) => ({
  source: "gps", on_date: "2026-01-05", animal_id: "h", minutes: 10, distance_m: 1000, max_speed_mps: 4, climb_m: 5, notes: "a", how_it_went: null,
  started_at: new Date(at).toISOString(), gaits, gait_edit: null, route: { coordinates: [[-111, 40, at], [-111, 40.001, at + 60_000]] }, ...extra,
});

test("merge: only two GPS rides of one day and horse that don't overlap; numbers add up, notes join", () => {
  const early = ride(T), late = ride(T + 3_600_000, { notes: "b", max_speed_mps: 6 });
  assert.equal(mergeBlock(late, early), null);
  assert.match(mergeBlock(early, ride(T + 30_000)), /overlap/);
  assert.match(mergeBlock(early, ride(T + 3_600_000, { on_date: "2026-01-06" })), /different days/);
  assert.match(mergeBlock(early, ride(T + 3_600_000, { animal_id: "other" })), /different horses/);
  assert.match(mergeBlock(early, ride(T + 3_600_000, { source: "manual" })), /GPS/);
  const m = mergeRides(late, early);
  assert.equal(m.minutes, 20);
  assert.equal(m.distance_m, 2000);
  assert.equal(m.max_speed_mps, 6);
  assert.equal(m.notes, "a\n\nb");
  assert.equal(m.gaits.walk_s, 120);
  assert.equal(m.gait_edit, null);
  assert.equal(m.points[0][2], T);
  assert.equal(m.started_at, early.started_at);
});

test("a ride saved where nobody asked who sees it never goes further than the horse's people", async () => {
  const { unaskedVisibility, VISIBILITY } = await import("../../src/features/riding-training/domain/ride-rules.ts");
  assert.deepEqual(VISIBILITY.map(unaskedVisibility), ["team", "team", "team", "private"]);
});
