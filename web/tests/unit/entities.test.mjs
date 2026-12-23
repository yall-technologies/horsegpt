// Unit tests for the horse and people page helpers (lib/entity-core.ts).
//   node --test tests/unit/entities.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { entityHref, exactMatches, groupBy, isSlug, kindFilter, normName, resultRefs, roleLabel, rolesLine, sexLabel, sumMoney, tabOf } from "../../lib/entity-core.ts";

test("tabs map to the search kind filter", () => {
  assert.equal(tabOf(undefined), "all");
  assert.equal(tabOf("nonsense"), "all");
  assert.equal(tabOf("mare"), "mare");
  assert.equal(kindFilter("all"), null);
  assert.equal(kindFilter("person"), "person");
});

test("links and slugs", () => {
  assert.equal(entityHref("person", "abc123abc123"), "/person/abc123abc123");
  assert.equal(entityHref("stallion", "abc123abc123"), "/horse/abc123abc123");
  assert.equal(isSlug("c0ffee000001"), true);
  assert.equal(isSlug("../etc"), false);
  assert.equal(isSlug(undefined), false);
});

test("exact name matching ignores case and punctuation", () => {
  const hits = [{ name: "Sample Quick Dash" }, { name: "SAMPLE QUICK DASH 2" }, { name: "Sample-Quick Dash" }];
  assert.equal(normName("  Sample   Iron   Blaze. "), "SAMPLE IRON BLAZE");
  assert.equal(exactMatches(hits, "SAMPLE QUICK DASH").length, 2);
  assert.equal(exactMatches(hits, "").length, 0);
});

test("resultRefs picks only sources the results function knows, capped", () => {
  const s = { barrel: ["a", " b "], equine: ["c"], prca: ["d"], roping: ["z"], allbreed: ["y"] };
  assert.deepEqual(resultRefs(s), [{ src: "barrel", ref: "a" }, { src: "barrel", ref: "b" }, { src: "equine", ref: "c" }, { src: "prca", ref: "d" }]);
  assert.deepEqual(resultRefs(s, ["equine"]), [{ src: "equine", ref: "c" }]);
  assert.equal(resultRefs(s, ["barrel", "equine", "prca"], 2).length, 2);
  assert.equal(resultRefs({ barrel: "abcdefghij".split("") }).length, 8);
  assert.deepEqual(resultRefs(null), []);
  assert.deepEqual(resultRefs({ barrel: "x" }), []);
  assert.deepEqual(resultRefs({ barrel: [1, "", null] }), []);
});

test("labels", () => {
  assert.equal(roleLabel("stallion_owner"), "Stallion owner");
  assert.equal(rolesLine(["rider", "owner", "rider"]), "Rider, Owner");
  assert.equal(rolesLine(null), "");
  assert.equal(sexLabel("m"), "Mare");
  assert.equal(sexLabel(null), null);
  assert.equal(sexLabel("Pony"), "Pony");
});

test("groupBy keeps first-seen order; sumMoney skips blanks", () => {
  assert.deepEqual(groupBy([{ r: "a", n: 1 }, { r: "b", n: 2 }, { r: "a", n: 3 }], (x) => x.r).map(([k, v]) => [k, v.length]), [["a", 2], ["b", 1]]);
  assert.equal(sumMoney([{ money: 10 }, { money: null }, { money: 5.5 }]), 15.5);
  assert.equal(sumMoney([{ money: null }]), null);
});
