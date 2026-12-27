// The tracker's own arithmetic: state steps, legs, GPS quality, voice, sessions, check-in times and what is sent.
import test from "node:test";
import assert from "node:assert/strict";
const D = "../../src/features/riding-training/domain/";
const { addFix, elapsedMs, finishAsOf, finishRide, legParts, pauseRide, readSaved, resumeRide, startRide, stoppedAt, switchHorses } = await import(`${D}tracker-state.ts`);
const { packTrack } = await import(`${D}pack-track.ts`);
const { gpsQuality, withinWords } = await import(`${D}gps-quality.ts`);
const { stepAt } = await import(`${D}session-clock.ts`);
const { commandOf, spokenMark, updateWords } = await import(`${D}ride-voice.ts`);
const { backChoices, checkinEnd } = await import(`${D}checkin-times.ts`);
const { cleanLegs } = await import(`${D}tracked-form.ts`);
const { ridesToSave, toSend } = await import(`${D}send-ride.ts`);
const { fallStep, newFallState } = await import(`${D}fall.ts`);
const { rideStats, speedNow } = await import(`${D}track-math.ts`);

const fresh = (horses = ["a"]) => startRide({ clientRef: "r", mode: "ride", horses, now: 1000 });
const fix = (lat, t, accuracy = 5) => ({ lat, lng: -100, t, accuracy });
const go = (r, fixes) => fixes.reduce((s, f) => addFix(s, f, 50) ?? s, r);

test("time runs only while tracking; a pause marks a break and its gap adds no distance", () => {
  let r = go(fresh(), [fix(40, 2000), fix(40.0001, 4000)]);
  assert.equal(elapsedMs(r, 5000), 4000);
  r = pauseRide(r, 6000);
  assert.equal(elapsedMs(r, 60_000), 5000);
  assert.equal(addFix(r, fix(40.5, 7000), 50), null);
  r = go(resumeRide(r, 10_000), [fix(40.001, 11_000), fix(40.0011, 13_000)]);
  assert.deepEqual(r.breaks, [2]);
  assert.equal(elapsedMs(r, 12_000), 7000);
  const d = rideStats(r.pts, r.breaks).distanceM;
  assert.ok(d > 20 && d < 24, String(d));
  assert.equal(elapsedMs(finishRide(r, 14_000), 99_000), 9000);
});

test("a vague reading, or the same spot again within seconds, isn't added; time never goes backwards", () => {
  const r = go(fresh(), [fix(40, 2000)]);
  assert.equal(addFix(r, fix(40.1, 3000, 51), 50), null);
  assert.equal(addFix(r, fix(40, 3000), 50), null);
  assert.equal(addFix(r, fix(40.1, 1500), 50).pts[1][2], 2001);
  assert.equal(addFix(r, fix(40.1, 4000), 50, 3000), null, "closer together than a whole day keeps");
});

test("switching horses splits the ride: each keeps its own time, line, breaks and heart rate", () => {
  let r = go(fresh(["a"]), [fix(40, 2000), fix(40.0001, 4000)]);
  r = switchHorses(r, ["b", "c"], 5000);
  r = go(r, [fix(40.0002, 6000)]);
  r = go(resumeRide(pauseRide(r, 7000), 8000), [fix(40.0003, 9000)]);
  r = { ...finishRide(r, 10_000), beats: [[3000, 80], [6500, 120]] };
  const [one, two] = legParts(r);
  assert.deepEqual([one.horses, one.activeMs, one.pts.length, one.breaks, one.beats], [["a"], 4000, 2, [], [[3000, 80]]]);
  assert.deepEqual([two.horses, two.activeMs, two.pts.length, two.breaks, two.beats], [["b", "c"], 4000, 2, [1], [[6500, 120]]]);
  assert.deepEqual(ridesToSave(r), [{ horses: ["a"], activeMs: 4000, points: one.pts, breaks: [], beats: one.beats }], "both are too short here, so the first stays");
});

test("a horse tapped by mistake for a moment isn't saved as a ride", () => {
  let r = go(fresh(["a"]), [fix(40, 2000)]);
  r = switchHorses(switchHorses(r, ["b"], 60_000), ["c"], 61_000);
  const legs = ridesToSave(finishRide(r, 120_000));
  assert.deepEqual(legs.map((l) => l.horses[0]), ["a", "c"]);
  assert.equal(toSend({ ...r, accSum: 12, accN: 2, routeId: "x" }, legs).accuracyM, 6);
});

test("standing still is noticed only with fresh GPS, and ending it then takes the wait back off", () => {
  const moving = go(fresh(), [fix(40, 2000), fix(40.001, 60_000)]);
  const still = go(moving, [fix(40.00101, 90_000), fix(40.00102, 180_000)]);
  assert.equal(stoppedAt(still, 181_000), 60_000);
  assert.equal(stoppedAt(still, 400_000), null, "no reading for a while says nothing");
  assert.equal(stoppedAt(fresh(), 5000), null);
  const done = finishAsOf(still, 60_000, 200_000);
  assert.equal(elapsedMs(done, 0), 59_000);
  assert.equal(done.pts.length, 2);
  assert.equal(done.status, "finished");
});

test("a ride left on the phone by the older tracker opens; junk doesn't", () => {
  const old = { v: 1, clientRef: "r", status: "paused", startedAt: 5, activeMs: 700, resumedAt: null, pts: [[1, 2, 3]], breaks: [], accSum: 4, accN: 1 };
  const r = readSaved(old);
  assert.equal(elapsedMs(r, 0), 700);
  assert.deepEqual([r.v, r.mode, r.status, r.pts.length, r.legs[0].horses], [2, "ride", "paused", 1, []]);
  for (const bad of [null, {}, { ...old, status: "idle" }, { ...old, pts: "x" }]) assert.equal(readSaved(bad), null);
  assert.deepEqual(readSaved(JSON.parse(JSON.stringify(r))), r);
});

test("a long track is thinned with its ends and breaks kept in place", () => {
  const pts = Array.from({ length: 1000 }, (_, i) => [i, 0, i]);
  const p = packTrack(pts, [333], 100);
  assert.ok(p.pts.length <= 102);
  assert.deepEqual([p.pts[0][0], p.pts.at(-1)[0], p.pts[p.breaks[0]][0]], [0, 999, 333]);
  assert.deepEqual(packTrack(pts, [333], 1000), { pts, breaks: [333] });
});

test("GPS words", () => {
  assert.deepEqual([null, 4, 5, 6, 20, 21].map((m) => gpsQuality(m, 5, 20)), ["none", "good", "good", "fair", "fair", "poor"]);
  assert.equal(withinWords(5, "us"), "16 ft");
  assert.equal(withinWords(5, "metric"), "5 m");
});

test("timed session: the step now, what is next, what is left, and the end", () => {
  const steps = [{ gait: "walk", minutes: 5 }, { gait: "trot", minutes: 2 }];
  assert.deepEqual(stepAt(steps, 60_000), { index: 0, step: steps[0], next: steps[1], leftMs: 240_000 });
  assert.equal(stepAt(steps, 300_000).next, null);
  assert.equal(stepAt(steps, 420_000), null);
});

test("voice: plain words work in English and Spanish; talking to the horse can't end the ride", () => {
  const heard = { "Start ride": "start", "please finish the ride": "finish", "stop my ride": "finish", pause: "pause", "OK, resume": "resume", "termina el paseo": "finish", pausa: "pause", "continúa": "resume", "empieza el cronómetro": "start" };
  for (const [words, want] of Object.entries(heard)) assert.equal(commandOf(words), want, words);
  for (const words of ["whoa", "stop", "good girl, stop that", "para", "start over", "we finished"]) assert.equal(commandOf(words), null, words);
});

test("spoken updates use whole words, once for each stretch", () => {
  assert.equal(updateWords({ distanceM: 1609.344, elapsedMs: 600_000, avgMps: 2.68224 }, "us"), "1.00 miles. 10 minutes. Average 6.0 miles an hour.");
  assert.equal(updateWords({ distanceM: 500, elapsedMs: 60_000, avgMps: 1 }, "metric"), "500 meters. 1 minute. Average 3.6 kilometers an hour.");
  assert.deepEqual([0, 999, 1000, 2500].map((m) => spokenMark(m, 1000)), [0, 0, 1, 2]);
  assert.equal(spokenMark(5000, 0), 0);
});

test("check-in times follow Admin's usual time and longest time", () => {
  assert.deepEqual(backChoices(90, 3).map((c) => c.label), ["In 1 hour", "In 1 hour 30 minutes", "In 2 hours", "In 3 hours", "At a time"]);
  assert.deepEqual(backChoices(60, 1).map((c) => c.value), ["60", ""]);
});

test("what the phone sends is cleaned before it is used", () => {
  const [leg] = cleanLegs([{ horses: ["a", "a", 4, ""], activeMs: -5, points: "x", breaks: [1.5, 2, -1], beats: [[1, 80.4], [2, 900], "x"] }, null]);
  assert.deepEqual(leg, { horses: ["a"], activeMs: 0, points: [], breaks: [2], beats: [[1, 80]] });
  for (const bad of [null, "x", {}, [null]]) assert.deepEqual(cleanLegs(bad), []);
});

test("speed now leaves out a GPS jump and an old pair of points", () => {
  const at = (lat, t) => [-100, lat, t];
  assert.ok(Math.abs(speedNow([at(40, 0), at(40.0001, 5000)]) - 2.2) < 0.1);
  for (const pts of [[], [at(40, 0)], [at(40, 0), at(40.01, 1000)], [at(40, 0), at(40.0001, 90_000)]]) assert.equal(speedNow(pts), 0);
});

test("the fall watch uses Admin's time for lying still", () => {
  const s = newFallState();
  assert.equal(fallStep(s, 40, 0, 10_000), false);
  assert.equal(fallStep(s, 9.8, 1000, 10_000), false);
  assert.equal(fallStep(s, 9.8, 10_500, 10_000), false);
  assert.equal(fallStep(s, 9.8, 11_000, 10_000), true);
});

test("the phone forgets a check-in only once it is closed or gone, never on a failure that passes", () => {
  assert.equal(checkinEnd(null), "closed");
  assert.equal(checkinEnd("HG_NOT_FOUND: no open check-in"), "gone");
  for (const e of ["fetch failed", "", "canceling statement due to statement timeout", "JWT expired"]) assert.equal(checkinEnd(e), "failed");
});
