// Unit tests for race-pick scoring, the leaderboard and race-card CSV import.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { POINTS, cleanOdds, csvCells, leaderboard, oddsValue, parseRaceCsv, scorePick } from "../../lib/race-picks.ts";

const finish = { a: 1, b: 2, c: 3, d: 4 };

test("scoring: win, place, show and exacta", () => {
  assert.deepEqual(scorePick({ win: "a", place: "b", show: "c", exactaFirst: "a", exactaSecond: "b" }, finish),
    { points: POINTS.win + POINTS.place + POINTS.show + POINTS.exacta, hits: { win: true, place: true, show: true, exacta: true } });
  assert.equal(scorePick({ win: "b" }, finish).points, 0, "second is not a win");
  assert.equal(scorePick({ place: "a" }, finish).points, POINTS.place, "winner counts as placed");
  assert.equal(scorePick({ show: "c" }, finish).points, POINTS.show);
  assert.equal(scorePick({ show: "d" }, finish).points, 0, "fourth is out of the money");
  assert.equal(scorePick({ exactaFirst: "b", exactaSecond: "a" }, finish).points, 0, "exacta must be in order");
  assert.equal(scorePick({ win: "zzz" }, finish).points, 0, "scratched or unknown horse scores nothing");
  assert.equal(scorePick({}, {}).points, 0);
});

test("leaderboard: totals, ties share a rank, my line marked", () => {
  const rows = [
    { userId: "u1", who: "A. A.", isMe: false, cardId: "c1", pick: { win: "a" }, finish },
    { userId: "u1", who: "A. A.", isMe: false, cardId: "c2", pick: { win: "b" }, finish },
    { userId: "u2", who: "B. B.", isMe: true, cardId: "c1", pick: { place: "a", show: "c" }, finish },
    { userId: "u3", who: "C. C.", isMe: false, cardId: "c1", pick: { exactaFirst: "a", exactaSecond: "b" }, finish },
  ];
  const lb = leaderboard(rows);
  assert.deepEqual(lb.map((l) => [l.who, l.points, l.rank]), [["C. C.", 10, 1], ["A. A.", 5, 2], ["B. B.", 5, 2]]);
  assert.equal(lb.find((l) => l.isMe).userId, "u2");
  assert.equal(lb.find((l) => l.userId === "u1").races, 2);
  assert.equal(lb[0].exactaHits, 1);
  assert.deepEqual(leaderboard([]), []);
});

test("odds: values and cleaning", () => {
  assert.equal(oddsValue("5-2"), 2.5);
  assert.equal(oddsValue("5/2"), 2.5);
  assert.equal(oddsValue("even"), 1);
  assert.equal(oddsValue("20"), 20);
  assert.equal(oddsValue("abc"), null);
  assert.equal(cleanOdds(" 5/2 "), "5-2");
  assert.equal(cleanOdds("Even"), "1-1");
  assert.equal(cleanOdds("2.5"), null);
  assert.equal(cleanOdds(""), null);
});

test("csv cells: quotes, commas and tabs", () => {
  assert.deepEqual(csvCells('1,"Sample, Dancer",J. Sample,"T ""Doc"" Sample",5-2'), ["1", "Sample, Dancer", "J. Sample", 'T "Doc" Sample', "5-2"]);
  assert.deepEqual(csvCells("2\tSample Comet\t\t\t3-1"), ["2", "Sample Comet", "", "", "3-1"]);
});

test("race card CSV without a header", () => {
  const r = parseRaceCsv("1,Sample Dancer,Sample Jockey,Sample Trainer,5-2\n\n2,Sample Comet,,,3/1\n1a,Sample Dust,,,even\n");
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.entries.map((e) => [e.programNo, e.horseName, e.morningLine]), [["1", "Sample Dancer", "5-2"], ["2", "Sample Comet", "3-1"], ["1A", "Sample Dust", "1-1"]]);
  assert.equal(r.entries[1].jockey, null);
});

test("race card CSV with a header in another order, and problems by line", () => {
  const r = parseRaceCsv("﻿Horse,Program,ML,Trainer,Silks\nSample Dancer,1,5-2,Sample Trainer,red\n,2,3-1\nSample Comet,X,4-1\nSample Dust,1,9-2\nSample Star,3,abc\n");
  assert.deepEqual(r.entries.map((e) => [e.programNo, e.horseName, e.trainer, e.morningLine]), [["1", "Sample Dancer", "Sample Trainer", "5-2"], ["3", "Sample Star", null, null]]);
  assert.equal(r.problems.length, 5);
  assert.match(r.problems[0], /Line 1: column not used: silks/);
  assert.match(r.problems[1], /Line 3: no horse name/);
  assert.match(r.problems[2], /Line 4: "X" isn't a program number/);
  assert.match(r.problems[3], /Line 5: program number 1 is already used/);
  assert.match(r.problems[4], /Line 6: morning line "abc"/);
});

test("race card CSV: empty file and more than 30 horses", () => {
  assert.deepEqual(parseRaceCsv("  \n"), { entries: [], problems: ["The file is empty."] });
  const big = parseRaceCsv(Array.from({ length: 32 }, (_, i) => `${i + 1},Sample ${i + 1}`).join("\n"));
  assert.equal(big.entries.length, 30);
  assert.match(big.problems[0], /at most 30/);
});
