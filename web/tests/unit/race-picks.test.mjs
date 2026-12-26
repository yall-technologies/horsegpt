// Unit tests for which parts of a race pick came in, and race-card CSV import. Points and boards: supabase/test/rls_racing_app.mjs.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanOdds, csvCells, oddsValue, parseRaceCsv } from "../../src/features/racing-fan/domain/race-csv.ts";
import { hitsOf } from "../../src/features/racing-fan/domain/hits.ts";

const finish = { a: 1, b: 2, c: 3, d: 4 };
const none = { win: false, place: false, show: false, exacta: false };

test("hits: winner, first or second, top three and first and second in order", () => {
  assert.deepEqual(hitsOf({ win: "a", place: "b", show: "c", exactaFirst: "a", exactaSecond: "b" }, finish), { win: true, place: true, show: true, exacta: true });
  assert.equal(hitsOf({ win: "b" }, finish).win, false, "second is not a win");
  assert.equal(hitsOf({ place: "a" }, finish).place, true, "winner counts as placed");
  assert.equal(hitsOf({ show: "c" }, finish).show, true);
  assert.equal(hitsOf({ show: "d" }, finish).show, false, "fourth is not in the top three");
  assert.equal(hitsOf({ exactaFirst: "b", exactaSecond: "a" }, finish).exacta, false, "the order counts");
  assert.deepEqual(hitsOf({ win: "zzz" }, finish), none, "scratched or unknown horse gets nothing");
  assert.deepEqual(hitsOf({}, {}), none);
});

test("hits: two horses share first place", () => {
  const tie = { a: 1, b: 1, c: 3 };
  assert.equal(hitsOf({ win: "a" }, tie).win, true);
  assert.equal(hitsOf({ win: "b" }, tie).win, true);
  assert.equal(hitsOf({ exactaFirst: "a", exactaSecond: "b" }, tie).exacta, true);
  assert.equal(hitsOf({ exactaFirst: "b", exactaSecond: "a" }, tie).exacta, true);
  assert.equal(hitsOf({ exactaFirst: "a", exactaSecond: "a" }, tie).exacta, false, "one horse cannot be both");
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
