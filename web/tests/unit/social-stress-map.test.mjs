// Corral stress cases: all 120 are listed once, and every database test named really exists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STRESS_CASES } from "../../src/features/social-feed/config/stress-cases.ts";

const LAST = 120;

test("SO-ST-001 to 120 each listed once", () => {
  const ids = STRESS_CASES.map(([id]) => id);
  assert.equal(ids.length, LAST);
  assert.equal(new Set(ids).size, LAST);
  assert.equal(ids.at(-1), `SO-ST-${LAST}`);
});

test("every db and covered case names a check that exists in its test file", () => {
  for (const [id, status, ref] of STRESS_CASES) {
    if (status !== "db" && status !== "covered") continue;
    const [file, name] = ref.split("::");
    const text = readFileSync(new URL(`../../supabase/test/${file}`, import.meta.url), "utf8");
    assert.ok(text.includes(`await check("${name}`), `${id}: no check starting "${name}" in ${file}`);
  }
});
