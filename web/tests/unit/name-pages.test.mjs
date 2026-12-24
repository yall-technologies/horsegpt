// Joined names: a "not me" claim can be made at any time without proof, and a page reads every list of a joined person.
import { test } from "node:test";
import assert from "node:assert/strict";
import { claimRule } from "../../lib/community-core.ts";
import { listedUnder, resultRefs } from "../../lib/entity-core.ts";

test("saying a name is a different person needs no proof and has no deadline", () => {
  const rule = claimRule("not_me", null, true, new Date("2026-12-23T00:00:00Z"));
  assert.deepEqual([rule.open, rule.evidenceRequired], [true, false]);
});

test("a person joined from many names has up to eight result lists read", () => {
  assert.equal(resultRefs({ barrel: "abcdefghij".split("") }).length, 8);
});

test("a list of results says which name or number it is under when there could be doubt", () => {
  const two = resultRefs({ barrel: ["wren sampleton", "wren mockley-jones"], prca: ["12"] });
  assert.deepEqual(two.map((r) => listedUnder(r, two, ["WREN SAMPLETON"])), ["WREN SAMPLETON", "Wren Mockley-Jones", null]);
  const numbers = resultRefs({ prca: ["12", "34"] });
  assert.deepEqual(numbers.map((r) => listedUnder(r, numbers, [])), ["#12", "#34"]);
  const one = resultRefs({ barrel: ["wren sampleton"] });
  assert.equal(listedUnder(one[0], one, ["WREN SAMPLETON"]), null);
  assert.equal(listedUnder(one[0], one, ["WREN SAMPLETON", "W SAMPLETON"]), "WREN SAMPLETON");
});
