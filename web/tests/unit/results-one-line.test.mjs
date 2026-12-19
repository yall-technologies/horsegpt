// StatBook W11: a run a source lists twice shows once and its money counts once; different runs all stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { oneLinePerRun } from "../../src/features/results-standings/domain/one-line-per-run.ts";

const line = (o = {}) => ({
  event_date: "2026-03-01", event_name: "SAMPLE SPRING RODEO", event_src: "barrel", event_ref: "e1", city: null, state: "TX",
  class_name: "Barrel Racing", discipline: "Barrel racing", go_round: null, place: "1", time_sec: 15.12, score: null, money: 2400,
  horse: "SAMPLE HORSE", horse_ref: "h1", rider: "SAMPLE RIDER", rider_ref: "r1", sire: null, source_label: "wpra.com", source_url: null, ...o,
});
const money = (ls) => ls.reduce((s, l) => s + (l.money ?? 0), 0);

test("the same run listed twice by one source counts once", () => {
  const out = oneLinePerRun([line(), line(), line({ place: "2", time_sec: 15.3, money: 1800 })]);
  assert.equal(out.length, 2);
  assert.equal(money(out), 4200);
});

test("runs that differ in time, round, horse or source all stay", () => {
  const ls = [line(), line({ time_sec: 15.2 }), line({ go_round: "2" }), line({ horse_ref: "h2" }), line({ source_label: "WPRA" })];
  assert.equal(oneLinePerRun(ls).length, 5);
});

test("order is kept and nothing is added", () => {
  const ls = [line({ place: "3" }), line({ place: "1" }), line({ place: "3" })];
  assert.deepEqual(oneLinePerRun(ls).map((l) => l.place), ["3", "1"]);
});
