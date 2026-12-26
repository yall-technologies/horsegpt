// Adding many horses at once, words for refused lists, and every horse list using the shared one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { listRefused } from "../../src/features/my-horses/domain/horse-list.ts";
import { readMany } from "../../src/features/my-horses/domain/many-horses.ts";

const TODAY = "2026-05-10";

test("each line is one horse, with commas or spreadsheet tabs", () => {
  const rows = readMany("Sample Dusty Echo, Dusty, qh, Mare, Bay, 2019\n\nSample Noble Grove\tBear\tPaint\tgelding\tSorrel\t2015\r\nSample Plain", TODAY, []);
  assert.deepEqual(rows.map((r) => r.line), [1, 3, 4]);
  assert.deepEqual(rows.map((r) => r.problem), [null, null, null]);
  assert.deepEqual([rows[0].values.breed, rows[0].values.sex, rows[0].values.foal_year], ["Quarter Horse", "mare", 2019]);
  assert.equal(rows[1].values.barn_name, "Bear");
  assert.equal(rows[2].values.breed, null);
});

test("a second copy, a bad year and a missing name are each named by line", () => {
  const rows = readMany("Sample One\nsample one\nSample Two,,,,,99\n,Bear\nSample Old", TODAY, [{ id: "a", name: "Sample Old", barn_name: null }]);
  assert.equal(rows[0].problem, null);
  assert.match(rows[1].problem, /already have a horse called/);
  assert.match(rows[2].problem, /4 digits/);
  assert.match(rows[3].problem, /name/);
  assert.match(rows[4].problem, /already have a horse called Sample Old/);
});

test("a refused group or search says why", () => {
  assert.match(listRefused("HG_LIMIT: 50", "group"), /as many groups/);
  assert.match(listRefused('duplicate key value violates unique constraint "horse_lists_one_name"', "search"), /already saved/);
  assert.match(listRefused("network", "group"), /Check your signal/);
});

test("every place that picks a horse uses the shared list, so starred horses come first there too", () => {
  const root = new URL("../../", import.meta.url).pathname;
  const own = ["app", "components", "src"].flatMap((d) => readdirSync(join(root, d), { recursive: true }).filter((f) => f.endsWith(".tsx")).map((f) => join(root, d, f)))
    .filter((f) => !f.endsWith("horse-options.tsx") && /\b(horses|myHorses)\.map\(\(\w+\) => <option/.test(readFileSync(f, "utf8")));
  assert.deepEqual(own, []);
});
