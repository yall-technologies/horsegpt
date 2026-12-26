// Which results pages may open without an account: a show, a horse and a rider, and nothing a member added.
import { test } from "node:test";
import assert from "node:assert/strict";
import { openResultsPath } from "../../src/features/results-standings/domain/open-pages.ts";
import { fitPicture, pictureHref } from "../../src/features/results-standings/domain/picture.ts";

test("only a published show, horse or rider opens, each on its slim page", () => {
  assert.equal(openResultsPath("/results/horse/barrel/sample%20horse"), "/open/results/horse/barrel/sample%20horse");
  assert.equal(openResultsPath("/results/event/prca/12"), "/open/results/event/prca/12");
  assert.equal(openResultsPath(pictureHref("/results/horse/barrel/sample%20horse")), "/open/results/picture/horse/barrel/sample%20horse");
  for (const path of ["/results", "/results/picture/run/abc", "/results/picture/season/barrel/x", "/results/season", "/results/following", "/results/run/abc", "/results/chances", "/results/download/horse/barrel/x", "/results/horse/other/x", "/results/horse/barrel/x/more", "/horses/x"])
    assert.equal(openResultsPath(path), null, path);
});

test("a picture leaves out what isn't known and cuts a name too long to fit", () => {
  const got = fitPicture({ top: "1st", name: "S".repeat(90), lines: [null, "", "Sample Show"], figures: [["Time or score", null], ["Money", "$125"]], source: "Sample" });
  assert.equal(got.name.length, 60);
  assert.ok(got.name.endsWith("…"));
  assert.deepEqual([got.lines, got.figures], [["Sample Show"], [["Money", "$125"]]]);
});
