// The bests on a horse's or rider's page, by what wins in each sport (lib/best-results.ts). The lists here have the form Admin writes them in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bestResults, readRules } from "../../lib/best-results.ts";

const RULES = readRules({ fastest: "Barrel racing; Poles ;Breakaway (from 1.2)", highest: "Bull riding (1 to 100); Gaited (TWH, Fino) (0 to 10); Cutting (60 to 80)", lowest: "Eventing (10 to 300)", skip: "Mixed tables (CC BY-SA 4.0); " });
const timed = (discipline, time_sec, place = null) => ({ discipline, time_sec, score: null, place });
const scored = (discipline, score, place = null) => ({ discipline, time_sec: null, score, place });

test("each sport has its own best time, so a breakaway time never stands as a barrel racer's best", () => {
  assert.deepEqual(bestResults([timed("Breakaway", 2.4, "1"), timed("Barrel racing", 15.2), timed("Barrel racing", 14.9, "3")], RULES).bests,
    [{ sport: "Barrel racing", win: "fastest", value: 14.9 }, { sport: "Breakaway", win: "fastest", value: 2.4 }]);
});

test("the sport with the most results comes first, and one sport written two ways is one sport", () => {
  assert.deepEqual(bestResults([timed("Barrel racing", 15.2), timed("Poles", 21.1), timed("poles ", 20.4)], RULES).bests.map((b) => [b.sport, b.value]), [["Poles", 20.4], ["Barrel racing", 15.2]]);
});

test("the highest score wins a bull riding, the lowest an eventing", () => {
  assert.deepEqual(bestResults([scored("Bull riding", 71), scored("Bull riding", 84.5), scored("Eventing", 51.6), scored("Eventing", 29.4)], RULES).bests,
    [{ sport: "Bull riding", win: "highest", value: 84.5 }, { sport: "Eventing", win: "lowest", value: 29.4 }]);
});

test("a total of several rides or judges is never the best", () => {
  assert.equal(bestResults([scored("Bull riding", 243), scored("Bull riding", 80)], RULES).bests[0].value, 80);
  assert.deepEqual(bestResults([scored("Cutting", 217.5)], RULES), { bests: [], noBest: [{ sport: "Cutting", why: "range" }] });
});

test("a sport on no list gets no best and is named", () => {
  assert.deepEqual(bestResults([timed("Ranch sorting", 41.2), scored("Show jumping", 4), timed(null, 9.8)], RULES), { bests: [], noBest: ["Ranch sorting", "Show jumping", "Sport not listed"].map((sport) => ({ sport, why: "rule" })) });
});

test("commas and brackets inside a sport's name stay part of it", () => {
  assert.equal(bestResults([scored("Gaited (TWH, Fino)", 7.1), scored("Gaited (TWH, Fino)", 19.2)], RULES).bests[0].value, 7.1);
});

test("a scratched horse, a run without a time, practice and an unclear time are never the best", () => {
  const lines = [timed("Barrel racing", 5.1, "Out"), timed("Barrel racing", 14.4, "No time"), timed("Barrel racing", 13.1, "Exhibition"), timed("Barrel racing", 6.2, "Time unclear"), timed("Barrel racing", null), timed("Barrel racing", 0)];
  assert.deepEqual(bestResults(lines, RULES), { bests: [], noBest: [] });
  assert.equal(bestResults([...lines, timed("Barrel racing", 15.3, "1st")], RULES).bests[0].value, 15.3);
});

test("with nothing on the lists no best is picked", () => {
  assert.deepEqual(bestResults([timed("Barrel racing", 15.3)], readRules({ fastest: "", highest: " ; ", lowest: "", skip: "" })), { bests: [], noBest: [{ sport: "Barrel racing", why: "rule" }] });
});

test("a source that mixes rules never gives a best: in its older tables the highest eventing score won", () => {
  const old = [["1", 128.4], ["2", 128], ["50", 22.4]].map(([place, score]) => ({ ...scored("Eventing", score, place), source_label: "Mixed tables (CC BY-SA 4.0)" }));
  assert.deepEqual(bestResults(old, RULES), { bests: [], noBest: [{ sport: "Eventing", why: "source" }] });
  assert.deepEqual(bestResults([...old, { ...scored("Eventing", 31.2), source_label: "Score archive" }], RULES), { bests: [{ sport: "Eventing", win: "lowest", value: 31.2 }], noBest: [] });
});

test("a time faster than anyone can run is never the best", () => {
  assert.equal(bestResults([timed("Breakaway", 0.8, "1"), timed("Breakaway", 2.1, "2")], RULES).bests[0].value, 2.1);
  assert.deepEqual(bestResults([timed("Breakaway", 0.8, "1")], RULES), { bests: [], noBest: [{ sport: "Breakaway", why: "range" }] });
});
