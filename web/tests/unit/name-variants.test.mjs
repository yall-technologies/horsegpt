import { test } from "node:test";
import assert from "node:assert/strict";
import { groupNameVariants, parseName } from "../../src/features/my-horses/domain/name-variants.ts";

const r = (name, n, slug = name) => ({ name, n, slug });
test("parses last-first, ampersand and town forms", () => {
  assert.deepEqual(parseName("Garrett, Jamie"), { last: "garrett", firsts: ["jamie"] });
  assert.deepEqual(parseName("Darrell & Jamie Garrett"), { last: "garrett", firsts: ["darrell", "jamie"] });
  assert.deepEqual(parseName("Jamie Garrett Byrdstown, TN"), { last: "garrett", firsts: ["jamie"] });
  assert.equal(parseName("Smith Ranch LLC").last, "smith");
});
test("six owner spellings collapse to two groups", () => {
  const g = groupNameVariants([r("Garrett, Jamie", 7), r("Darrell & Jamie Garrett", 6), r("Jamie & Darrell Garrett", 3), r("Cindy & Mike Toll", 2), r("Cindy Toll", 1), r("Jamie Garrett Byrdstown, TN", 1)]);
  assert.equal(g.length, 2);
  const gar = g.find((x) => x.primary.name === "Garrett, Jamie");
  assert.equal(gar.variants.length, 3);
  assert.equal(gar.n, 17);
});
test("different surnames or unrelated first names stay apart; initials merge", () => {
  assert.equal(groupNameVariants([r("Jamie Garrett", 1), r("Pat Garrett", 1)]).length, 2);
  assert.equal(groupNameVariants([r("J. Garrett", 1), r("Jamie Garrett", 2)]).length, 1);
  assert.equal(groupNameVariants([r("Kurt Stone", null)]).length, 1);
});
