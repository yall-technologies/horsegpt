import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const sql = read("supabase/migrations/20261224217000_horsegpt_papers_read_not_invented.sql");
const save = read("src/features/vetvault/actions/save-coggins.ts");

test("filing a Coggins saves one care record and calls no rule that makes others", () => {
  assert.match(save, /addCareRecord/);
  assert.doesNotMatch(save, /cascade/);
  for (const fn of ["lane3_coggins_cascade", "lane3_brand_cascade"]) {
    assert.match(sql, new RegExp(`revoke all on function horsegpt\\.${fn}\\(uuid\\) from public, anon, authenticated`));
  }
});

test("only a clear Coggins gets a good-until date", () => {
  assert.match(save, /cogginsProblem\(result\) \? \{\} : \{ nextDueOn/);
});
