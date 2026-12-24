// The weekly answer test is red when it asked nothing (it showed green on Dec 21 with its settings missing).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

test("missing settings end the run red and name what is missing", () => {
  const r = spawnSync(process.execPath, ["scripts/answer-test.mjs"], { env: { PATH: process.env.PATH, APP_URL: "https://app.example.test" }, encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /No question was asked: missing settings ANSWER_TEST_EMAIL/);
  assert.doesNotMatch(r.stdout, /APP_URL/);
});

test("the weekly job has no way to skip a step and stay green", () => {
  const job = readFileSync("../.github/workflows/answer-test.yml", "utf8");
  assert.doesNotMatch(job, /ready=no|if: |continue-on-error/);
  assert.match(job, /exit 1/);
});
