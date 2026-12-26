// Pedigree paths, brothers and sisters, choosing a parent, comparing, and prize money by year.
import { test } from "node:test";
import assert from "node:assert/strict";
import { femaleLine, generation, graft, isPath, pathOf, siblings, sideOf, treeSizes } from "../../src/features/my-horses/domain/pedigree.ts";
import { cannotBe, readPick } from "../../src/features/my-horses/domain/parent-choice.ts";
import { compareRefs, compareValue } from "../../src/features/my-horses/domain/compare-refs.ts";
import { prizeYears } from "../../src/features/my-horses/domain/prize-years.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

test("a path and the database's words for it say the same ancestor", () => {
  assert.equal(sideOf("DS"), "dam.sire");
  assert.equal(pathOf("dam.sire"), "DS");
  assert.deepEqual(generation(2), ["SS", "SD", "DS", "DD"]);
  assert.equal(isPath("SDX", 5), false);
  assert.equal(isPath("", 5), false);
  assert.equal(isPath("SDSDSD", 5), false);
});

test("the tree stays between the smallest size and Admin's most", () => {
  assert.deepEqual(treeSizes(undefined, 4, 5), { depth: 4, sizes: [3, 4, 5] });
  assert.equal(treeSizes("9", 4, 5).depth, 5);
  assert.equal(treeSizes("1", 4, 5).depth, 3);
  assert.equal(treeSizes("abc", 4, 5).depth, 4);
});

test("a parent's ancestors fill gaps, never replace what was typed, and stop at the depth", () => {
  const tree = new Map([["S", "Typed"], ["SS", "Kept"]]);
  graft(tree, "S", [["S", "Other"], ["D", "Added"], ["DDD", "Too far"]], 3);
  assert.deepEqual([...tree], [["S", "Typed"], ["SS", "Kept"], ["SD", "Added"]]);
  assert.deepEqual(femaleLine(new Map([["D", "Dam"], ["DD", "Granddam"], ["DDDD", "Past a gap"]])), ["Dam", "Granddam"]);
});

test("same sire and dam is full, same dam alone is half, the horse itself is left out", () => {
  const f = (horse_id) => ({ horse_id });
  assert.deepEqual(siblings([f("1"), f("2"), f("9"), f("8")], [f("1"), f("2"), f("3")], "1"), { full: [f("2")], dam: [f("3")], sireOnly: 2 });
});

test("a parent has to be possible", () => {
  assert.deepEqual(readPick(`a:${A}`), { animal: A, registry: null });
  assert.deepEqual(readPick("r:39616"), { animal: null, registry: "39616" });
  assert.deepEqual(readPick(""), { animal: null, registry: null });
  assert.equal(readPick("a:nope"), null);
  const h = (id, sex, foal_year) => ({ id, sex, foal_year });
  assert.match(cannotBe("S", h(A, null, 2015), h(A, null, 2000)), /own parent/);
  assert.match(cannotBe("S", h(A, null, 2015), h(B, "mare", 2000)), /can't be the sire/);
  assert.match(cannotBe("D", h(A, null, 2015), h(B, "gelding", 2000)), /can't be the dam/);
  assert.match(cannotBe("D", h(A, null, 2015), h(B, "mare", 2015)), /same year or later/);
  assert.equal(cannotBe("S", h(A, null, 2015), h(B, "gelding", 2005)), null);
});

test("the address holds each horse once, up to Admin's most", () => {
  assert.deepEqual(compareRefs([`a-${A}`, "", A, "39616~Sample Echo", `a-${B}`, "<x>"], 3), [{ ref: `a-${A}` }, { ref: "39616", name: "Sample Echo" }, { ref: `a-${B}` }]);
  assert.equal(compareRefs([`a-${A}`, `a-${B}`], 1).length, 1);
  assert.deepEqual(compareRefs(undefined, 3), []);
  assert.equal(compareValue("39616", "Sample Echo"), "39616~Sample Echo");
});

test("prize money is kept apart by year and publisher, and a line without a date or money is left out", () => {
  const l = (event_date, source_label, money) => ({ event_date, source_label, money });
  assert.deepEqual(prizeYears([l("2024-05-01", "One", 100), l("2025-01-02", "One", 50), l("2025-03-02", "One", 25), l("2025-03-02", "Two", 25), l(null, "One", 9), l("2025-04-01", "One", null)]),
    [{ year: "2025", from: "One", dollars: 75, results: 2 }, { year: "2025", from: "Two", dollars: 25, results: 1 }, { year: "2024", from: "One", dollars: 100, results: 1 }]);
});
