import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("rulebook seed lists the six associations the story adds", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261220160000_horsegpt_rulebook_studio.sql", import.meta.url), "utf8");
  for (const abbrev of ["WPRA", "PRCA", "BFA", "BBR", "USTRC", "WSTR"]) {
    assert.match(sql, new RegExp(`'${abbrev}'`));
  }
  assert.match(sql, /nominated_to/);
  assert.match(sql, /watch\.every_days/);
  assert.doesNotMatch(sql, /alter table ident\.things/i);
});
