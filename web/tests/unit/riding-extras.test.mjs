// Riding extras: heart-rate values, challenges, settings choices and the Admin list checks.
//   node --test tests/unit/riding-extras.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHeartRate } from "../../src/features/riding-training/domain/heart-rate.ts";
import { amountWords, challengeProblem, challengeState, joinProblem, placeWords, storedTarget } from "../../src/features/riding-training/domain/challenges.ts";
import { nearestChoice, spokenChoices, zoneWords } from "../../src/features/riding-training/domain/ride-settings.ts";
import { detailProblem, entryProblem, LIST_LABEL } from "../../src/features/riding-training/domain/list-check.ts";
import { detailFromForm } from "../../src/features/riding-training/domain/list-form.ts";

const view = (...bytes) => new DataView(new Uint8Array(bytes).buffer);

test("heart rate: one byte, two bytes, extra fields, and cut-short values", () => {
  assert.equal(parseHeartRate(view(0x00, 72)), 72);
  assert.equal(parseHeartRate(view(0x16, 180, 0x20, 0x03)), 180);
  assert.equal(parseHeartRate(view(0x01, 0x2c, 0x01)), 300);
  assert.equal(parseHeartRate(view(0x01, 0x48, 0x00, 0x10, 0x04)), 72);
  assert.equal(parseHeartRate(view(0x00)), null);
  assert.equal(parseHeartRate(view(0x01, 72)), null);
  assert.equal(parseHeartRate(view(0x00, 0)), null);
});

const good = { title: "June miles", about: "", measure: "miles", target: "", startsOn: "2027-06-01", endsOn: "2027-06-30", visibility: "members" };

test("a new challenge is checked in plain words", () => {
  assert.equal(challengeProblem(good, "2027-05-01"), null);
  assert.match(challengeProblem({ ...good, title: " " }, "2027-05-01"), /name/);
  assert.match(challengeProblem({ ...good, endsOn: "2027-05-01" }, "2027-05-01"), /before the first day/);
  assert.match(challengeProblem(good, "2027-07-01"), /already passed/);
  assert.equal(challengeProblem({ ...good, endsOn: "2028-06-01" }, "2027-05-01"), null); // 366 days, across a leap day
  assert.match(challengeProblem({ ...good, endsOn: "2028-06-02" }, "2027-05-01"), /366 days/);
  assert.match(challengeProblem({ ...good, target: "-3" }, "2027-05-01"), /target/);
  assert.match(challengeProblem({ ...good, visibility: "team" }, "2027-05-01"), /who can join/);
});

test("join refusals, amounts, places and dates", () => {
  assert.equal(joinProblem("HG_OVER: this challenge has ended"), "This challenge has ended.");
  assert.match(joinProblem("HG_FULL: 200 riders at most"), /200 riders/);
  assert.match(joinProblem("HG_NOT_FOUND"), /isn't open to you/);
  assert.doesNotMatch(joinProblem("something odd"), /HG_|odd/);
  assert.equal(amountWords("rides", 1, "us"), "1 ride");
  assert.equal(amountWords("miles", 10, "us"), "10 mi");
  assert.equal(amountWords("miles", 10, "metric"), "16.1 km");
  assert.equal(storedTarget("miles", 16.09344, "metric"), 10);
  assert.equal(storedTarget("hours", 5, "metric"), 5);
  const board = [{ place: 1 }, { place: 1 }, { place: 3 }];
  assert.equal(placeWords(1, board), "Place 1, tied");
  assert.equal(placeWords(3, board), "Place 3");
  assert.equal(challengeState({ starts_on: "2027-06-01", ends_on: "2027-06-30" }, "2027-06-30"), "on");
  assert.equal(challengeState({ starts_on: "2027-06-01", ends_on: "2027-06-30" }, "2027-07-01"), "over");
});

test("spoken and hidden-zone choices follow the member's units", () => {
  assert.deepEqual(spokenChoices("metric").map((c) => c.m), [1000, 2000, 5000]);
  assert.equal(nearestChoice(1609, spokenChoices("metric")), 2000);
  assert.equal(nearestChoice(1609, spokenChoices("us")), 1609);
  assert.equal(zoneWords(100, "us"), "330 ft");
  assert.equal(zoneWords(2000, "us"), "1.24 mi");
  assert.equal(zoneWords(500, "metric"), "500 m");
  assert.equal(zoneWords(2000, "metric"), "2 km");
});

test("Admin list entries are checked before they save", () => {
  assert.equal(Object.keys(LIST_LABEL).length, 13);
  assert.equal(detailProblem("badge", { measure: "rides", at: 5, how: "Log 5 rides." }), null);
  assert.match(detailProblem("badge", { measure: "laps", at: 5, how: "x" }), /counts/);
  assert.equal(detailProblem("gait_band", { stand: 0.9, walk: 4.9, trot: 10.1, canter: 15.7 }), null);
  assert.match(detailProblem("gait_band", { stand: 0.9, walk: 4.9, trot: 4, canter: 15.7 }), /faster than/);
  assert.match(detailProblem("trail_word", {}), /warning/);
  assert.equal(detailProblem("workout_group", {}), null);
  assert.match(detailProblem("session", { steps: [{ gait: "run", minutes: 2 }] }), /gait/);
  assert.match(detailProblem("pattern", { marks: ["A"], shpae: [] }), /"shpae" isn't a field/);
  assert.match(detailProblem("drill", []), /one object/);
  assert.match(entryProblem("", "1"), /name/);
  assert.match(entryProblem("A", "1.5"), /whole number/);
  assert.equal(entryProblem("A", "0"), null);
});

test("the editor's inputs and JSON box become details", () => {
  const form = (o) => (k) => o[k] ?? "";
  assert.deepEqual(detailFromForm("goal_type", form({ app: "riding", words: "ride, lope ,," })), { ok: true, detail: { app: "riding", words: ["ride", "lope"] } });
  assert.deepEqual(detailFromForm("level", form({ at: "250" })), { ok: true, detail: { at: 250 } });
  assert.deepEqual(detailFromForm("drill", form({ json: '{"match":"circle"}' })), { ok: true, detail: { match: "circle" } });
  assert.equal(detailFromForm("drill", form({ json: "{match" })).ok, false);
});
