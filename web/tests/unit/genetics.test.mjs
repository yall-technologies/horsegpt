// Foal color calculator: crosses, color names, lethal white warning and reading color names.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PARENT, choiceDist, colorName, crossLocus, foalOdds, parentFromColor } from "../../lib/genetics.ts";

const P = (o) => ({ ...DEFAULT_PARENT, E: "ee", A: "aa", ...o });
const odds = (s, d) => Object.fromEntries(foalOdds(P(s), P(d)).colors.map((c) => [c.name, c.pct]));
const G = (o) => ({ E: ["e", "e"], A: ["a", "a"], Cr: ["n", "n"], D: ["n", "n"], G: ["n", "n"], TO: ["n", "n"], Rn: ["n", "n"], Z: ["n", "n"], Ch: ["n", "n"], Prl: ["n", "n"], O: ["n", "n"], ...o });

test("odds at one gene follow Mendel", () => {
  const r = crossLocus(choiceDist("Cr", "Crn"), choiceDist("Cr", "Crn"));
  const by = Object.fromEntries(r.map((x) => [x.g.join("/"), x.p]));
  assert.equal(by["Cr/Cr"], 0.25); assert.equal(by["Cr/n"], 0.5); assert.equal(by["n/n"], 0.25);
  const total = crossLocus(choiceDist("E", "?"), choiceDist("E", "E?")).reduce((s, x) => s + x.p, 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
});

test("chestnut x chestnut is always chestnut", () => {
  assert.deepEqual(odds({}, {}), { Chestnut: 100 });
});

test("palomino x palomino: 25 chestnut, 50 palomino, 25 cremello", () => {
  assert.deepEqual(odds({ Cr: "Crn" }, { Cr: "Crn" }), { Chestnut: 25, Palomino: 50, Cremello: 25 });
});

test("tested bay (Ee Aa) x chestnut (ee aa)", () => {
  assert.deepEqual(odds({ E: "Ee", A: "Aa" }, {}), { Bay: 25, Black: 25, Chestnut: 50 });
});

test("homozygous black (EE aa) x cremello: all smoky black", () => {
  assert.deepEqual(odds({ E: "EE", A: "aa" }, { E: "ee", A: "aa", Cr: "CrCr" }), { "Smoky black": 100 });
});

test("two frame carriers: 25% lethal white with a warning", () => {
  const r = foalOdds(P({ O: "On" }), P({ O: "On" }));
  assert.equal(r.lethalWhitePct, 25);
  assert.match(r.warnings[0], /lethal white/);
  const by = Object.fromEntries(r.colors.map((c) => [c.name, c.pct]));
  assert.equal(by["Chestnut frame overo"], 50);
  assert.equal(by["Lethal white (does not survive)"], 25);
});

test("one frame parent: no lethal white", () => {
  const r = foalOdds(P({ O: "On" }), P({}));
  assert.equal(r.lethalWhitePct, 0);
  assert.ok(!r.warnings.some((w) => /lethal/.test(w)));
});

test("gray: one copy passes to half; two copies to all", () => {
  assert.equal(foalOdds(P({ G: "Gn" }), P({})).grayPct, 50);
  assert.equal(foalOdds(P({ G: "GG" }), P({})).grayPct, 100);
  assert.ok(Math.abs(foalOdds(P({ G: "G?" }), P({})).grayPct - 66.7) < 0.1);
});

test("homozygous tobiano: every foal is tobiano", () => {
  const r = foalOdds(P({ TO: "TOTO" }), P({}));
  assert.ok(r.colors.every((c) => /tobiano/.test(c.name)));
});

test("color names", () => {
  assert.equal(colorName(G({})), "Chestnut");
  assert.equal(colorName(G({ E: ["E", "e"], A: ["A", "a"], Cr: ["Cr", "n"] })), "Buckskin");
  assert.equal(colorName(G({ E: ["E", "E"], D: ["D", "n"] })), "Grulla");
  assert.equal(colorName(G({ E: ["E", "E"], A: ["A", "A"], Rn: ["Rn", "n"] })), "Bay roan");
  assert.equal(colorName(G({ E: ["E", "E"], Rn: ["Rn", "n"] })), "Blue roan");
  assert.equal(colorName(G({ Rn: ["Rn", "n"] })), "Red roan");
  assert.equal(colorName(G({ Ch: ["Ch", "n"] })), "Gold champagne");
  assert.equal(colorName(G({ E: ["E", "e"], Ch: ["Ch", "n"], Cr: ["Cr", "n"] })), "Classic cream champagne");
  assert.equal(colorName(G({ E: ["E", "e"], A: ["A", "a"], Z: ["Z", "n"] })), "Silver bay");
  assert.equal(colorName(G({ Z: ["Z", "n"] })), "Chestnut", "silver hides on red");
  assert.equal(colorName(G({ Cr: ["Cr", "n"], Prl: ["Prl", "n"] })), "Palomino pearl");
  assert.equal(colorName(G({ Prl: ["Prl", "Prl"] })), "Chestnut pearl");
  assert.equal(colorName(G({ Prl: ["Prl", "n"] })), "Chestnut", "one pearl alone does not show");
  assert.equal(colorName(G({ E: ["E", "e"], A: ["At", "a"] })), "Seal brown");
  assert.equal(colorName(G({ G: ["G", "n"], Cr: ["Cr", "n"], TO: ["TO", "n"] })), "Gray (born palomino tobiano)");
  assert.equal(colorName(G({ TO: ["TO", "n"], O: ["O", "n"] })), "Chestnut tovero (tobiano and frame)");
  assert.equal(colorName(G({ Cr: ["Cr", "n"], D: ["D", "n"] })), "Dunalino");
});

test("percentages add up to 100 for a busy cross", () => {
  const r = foalOdds(parentFromColor("Bay roan tobiano"), parentFromColor("Grulla"));
  const sum = r.colors.reduce((s, c) => s + c.pct, 0);
  assert.ok(Math.abs(sum - 100) < 1, `sum ${sum}`);
  assert.ok(r.warnings.some((w) => /Not tested/.test(w)));
});

test("reading color names from a horse record", () => {
  assert.equal(parentFromColor("Sorrel").E, "ee");
  assert.deepEqual([parentFromColor("Palomino").E, parentFromColor("Palomino").Cr], ["ee", "Crn"]);
  const b = parentFromColor("Blue roan");
  assert.deepEqual([b.E, b.A, b.Rn], ["E?", "aa", "Rn?"]);
  assert.equal(parentFromColor("Perlino").Cr, "CrCr");
  assert.equal(parentFromColor("Grey").G, "G?");
  assert.equal(parentFromColor("Bay frame overo").O, "On");
  assert.equal(parentFromColor("Buckskin").A, "A?");
  assert.equal(parentFromColor("").E, "?");
  assert.equal(parentFromColor("Seal brown").A, "At?");
});
