// Year-end report: earnings on file less costs, and the comparison with 1099 forms.
import { test } from "node:test";
import assert from "node:assert/strict";
import { earnedAgainstSpent, earnedSpentCsv, formsGap } from "../../lib/earned-spent.ts";

const horse = (winnings, winningsRuns = 0, board = 0, other = 0) => ({ winnings, winningsRuns, board, other });

test("winnings, board and other income add up and costs come off", () => {
  const t = earnedAgainstSpent([horse(250_050, 3), horse(null, 0, 60_000), horse(10_001, 1, 0, 5_000)], 400_000);
  assert.deepEqual(t.lines, [{ name: "Winnings (4 runs)", cents: 260_051 }, { name: "Board and lease paid to you", cents: 60_000 }, { name: "Other paid invoices", cents: 5_000 }]);
  assert.deepEqual([t.earned, t.spent, t.net, t.noWinnings], [325_051, 400_000, -74_949, false]);
});

test("no winnings on file is said, and never taken for a zero that was recorded", () => {
  assert.equal(earnedAgainstSpent([horse(null)], 100).noWinnings, true);
  assert.equal(earnedAgainstSpent([horse(0, 2)], 100).noWinnings, false);
  assert.deepEqual(earnedAgainstSpent([], 0), { lines: [], earned: 0, spent: 0, net: 0, noWinnings: true });
});

test("1099 forms are compared to the cent", () => {
  assert.deepEqual(formsGap(100_000, 100_000), { kind: "same", cents: 0 });
  assert.deepEqual(formsGap(100_001, 100_000), { kind: "forms_more", cents: 1 });
  assert.deepEqual(formsGap(90_000, 100_000), { kind: "app_more", cents: 10_000 });
});

test("the file for the accountant carries the same numbers", () => {
  const csv = earnedSpentCsv("2026", earnedAgainstSpent([horse(5_000, 1)], 7_550));
  for (const line of ["Winnings (1 run),50.00", "Earned in 2026,50.00", "Spent in 2026,-75.50", "Left after costs,-25.50"]) assert.ok(csv.includes(line), `${line} missing from ${csv}`);
});
