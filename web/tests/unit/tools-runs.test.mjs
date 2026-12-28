// Unit tests for the Tools area: run times, run analysis and dressage.
// node --test tests/unit/tools-runs.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatMs, parseTime, parseSplits, runStats, divisionBands, divisionFor, segmentsFromMarks, slope, groupRuns } from "../../src/features/tools/domain/runs.ts";
import { PRACTICE_TESTS, arenaLetters, resolvePath, callText, testBySlug } from "../../src/features/tools/domain/dressage.ts";

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test("run times: format and parse", () => {
  assert.equal(formatMs(15432), "15.432"); assert.equal(formatMs(15439, 2), "15.43"); assert.equal(formatMs(62500, 2), "1:02.50");
  assert.equal(parseTime("15.432"), 15432); assert.equal(parseTime("1:02.5"), 62500); assert.equal(parseTime("16 s"), 16000);
  assert.equal(parseTime("abc"), null); assert.equal(parseTime("1:75"), null);
  assert.deepEqual(parseSplits("3.1, 4.2 5"), [3100, 4200, 5000]); assert.equal(parseSplits("3.1, x"), null);
  assert.deepEqual(segmentsFromMarks([3000, 7500, 12000, 15200]), [3000, 4500, 4500, 3200]);
});

test("run stats: best, average, trend and the split that loses most", () => {
  const runs = [
    { id: "a", date: "2026-12-01", ms: 16000, splits: [3000, 4500, 5000, 3500], pattern: "barrels", horseId: "h" },
    { id: "b", date: "2026-12-02", ms: 15800, splits: [3100, 4400, 4900, 3400], pattern: "barrels", horseId: "h" },
    { id: "c", date: "2026-12-03", ms: 15500, splits: [3000, 4400, 4700, 3400], pattern: "barrels", horseId: "h" },
  ];
  const s = runStats(runs);
  assert.equal(s.best.id, "c"); near(s.average, 15766.67, 0.1); assert.ok(s.trendPerRun < 0);
  assert.match(s.trendWords, /faster/);
  assert.deepEqual(s.bestSplits, [3000, 4400, 4700, 3400]);
  assert.equal(s.slowestSplit.index, 2); // barrel 3 loses the most
  assert.equal(slope([1, 2]), null);
  assert.equal(groupRuns(runs).get("h::barrels").length, 3);
});

test("D bands from the list of splits, one for each line after the first", () => {
  const half = [0.5, 0.5, 0.5];
  const b = divisionBands(15000, half);
  assert.deepEqual(b.map((x) => x.d), [1, 2, 3, 4]);
  assert.equal(b[1].from, 15500); assert.equal(b[0].to, 15499); assert.equal(b[3].to, null);
  assert.equal(divisionFor(15000, 15000, half), 1); assert.equal(divisionFor(15499, 15000, half), 1); assert.equal(divisionFor(15500, 15000, half), 2);
  assert.equal(divisionFor(17000, 15000, half), 4); assert.equal(divisionFor(14000, 15000, half), null);
  assert.equal(divisionFor(16000, 15000, [1, 1, 1]), 2);
  assert.deepEqual(divisionBands(15000, [1, 1]).map((x) => x.from), [15000, 16000, 17000]); // NBHA 3D
  assert.deepEqual(divisionBands(15000, [0.5, 0.5, 0.5, 0.5]).map((x) => x.d), [1, 2, 3, 4, 5]);
  assert.equal(divisionBands(15000, []), null); assert.equal(divisionBands(15000, [0.5, 0]), null); assert.equal(divisionBands(0, half), null);
});

test("dressage practice tests: original, three of them, every path resolves", () => {
  assert.equal(PRACTICE_TESTS.length, 3);
  for (const t of PRACTICE_TESTS) {
    assert.match(t.title, /^HorseGPT practice test/);
    t.movements.forEach((m, i) => {
      assert.equal(m.n, i + 1);
      assert.ok(resolvePath(m, t.arena).length >= 2, `${t.slug} #${m.n} draws a line`);
    });
  }
  assert.deepEqual(arenaLetters("20x40").E, { x: 0, y: 20 });
  assert.deepEqual(arenaLetters("20x60").B, { x: 20, y: 30 });
  assert.match(callText(testBySlug("intro-walk-trot").movements[0]), /^Movement 1\. A to X\./);
});
