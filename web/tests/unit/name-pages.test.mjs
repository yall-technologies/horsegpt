// Joined names: a "not me" claim can be made at any time without proof, and a page reads every list of a joined person.
import { test } from "node:test";
import assert from "node:assert/strict";
import { claimRule } from "../../lib/community-core.ts";
import { resultRefs } from "../../lib/entity-core.ts";

test("saying a name is a different person needs no proof and has no deadline", () => {
  const rule = claimRule("not_me", null, true, new Date("2026-12-23T00:00:00Z"));
  assert.deepEqual([rule.open, rule.evidenceRequired], [true, false]);
});

test("a person joined from many names has up to eight result lists read", () => {
  assert.equal(resultRefs({ barrel: "abcdefghij".split("") }).length, 8);
});
