// Which results pages may open without an account: a show, a horse and a rider, and nothing a member added.
import { test } from "node:test";
import assert from "node:assert/strict";
import { openResultsPath } from "../../src/features/results-standings/domain/open-pages.ts";

test("only a published show, horse or rider opens, each on its slim page", () => {
  assert.equal(openResultsPath("/results/horse/barrel/sample%20horse"), "/open/results/horse/barrel/sample%20horse");
  assert.equal(openResultsPath("/results/event/prca/12"), "/open/results/event/prca/12");
  for (const path of ["/results", "/results/season", "/results/following", "/results/run/abc", "/results/chances", "/results/download/horse/barrel/x", "/results/horse/other/x", "/results/horse/barrel/x/more", "/horses/x"])
    assert.equal(openResultsPath(path), null, path);
});
