// Unit tests for matching a mare, a cross's record, a stallion's value report and incentive dates.
//   node --test tests/unit/breeding-match.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreMatch, sharedPrograms } from "../../src/features/breeding-stallions/domain/match-score.ts";
import { crossRecord, damsToCheck, mergeFoals } from "../../src/features/breeding-stallions/domain/cross-record.ts";
import { programYears, progenyValue, soldYears } from "../../src/features/breeding-stallions/domain/sire-value.ts";
import { comingDeadlines } from "../../src/features/breeding-stallions/domain/incentive-dates.ts";

const facts = (o = {}) => ({
  coi: null, hisPedigree: "none", herPedigree: "none", coiLimitPct: 6, herPrograms: [], hisPrograms: [], feeCents: null, maxFeeCents: null,
  methodWanted: null, methods: null, stateWanted: null, state: null, liveFoal: false, progeny: null, ...o,
});
const words = (s) => s.reasons.map((r) => r.words).join(" | ");
const both = { hisPedigree: "registry", herPedigree: "registry" };

test("nothing known scores nothing, and every reason is marked not known", () => {
  const s = scoreMatch(facts());
  assert.equal(s.points, 0);
  assert.ok(s.reasons.every((r) => r.tone === "unknown"));
  assert.match(words(s), /his pedigree isn't on file/);
  assert.match(words(s), /her pedigree isn't on file/);
});
test("a clean cross with both pedigrees counts for him", () => {
  const s = scoreMatch(facts({ ...both, coi: 0 }));
  assert.equal(s.points, 2);
  assert.match(words(s), /No horse on both sides/);
});
test("zero inbreeding from parents' names only is not counted", () => {
  const s = scoreMatch(facts({ coi: 0, hisPedigree: "names", herPedigree: "registry" }));
  assert.equal(s.points, 0);
  assert.match(words(s), /only the parents' names are on file for him/);
});
test("inbreeding above the limit marks him down, within it does not", () => {
  const over = scoreMatch(facts({ ...both, coi: 0.125 }));
  assert.ok(over.points < 0);
  assert.equal(over.reasons[0].tone, "watch");
  assert.match(over.reasons[0].words, /12\.50%, above 6%/);
  assert.ok(scoreMatch(facts({ ...both, coi: 0.03 })).points > 0);
});
test("shared inbreeding found in part of a pedigree still counts against", () => {
  const s = scoreMatch(facts({ coi: 0.25, hisPedigree: "none", herPedigree: "registry" }));
  assert.ok(s.points < 0);
  assert.match(words(s), /at least 25\.00%/);
});
test("shared programs ignore capitals and add points", () => {
  assert.deepEqual(sharedPrograms(["royal crown "], ["Royal Crown", "Other"]), ["Royal Crown"]);
  const s = scoreMatch(facts({ herPrograms: ["Royal Crown"], hisPrograms: ["ROYAL CROWN"] }));
  assert.equal(s.points, 2);
  assert.match(words(s), /foal may qualify/);
});
test("fee within and over the most, and an unlisted fee is neither", () => {
  assert.equal(scoreMatch(facts({ feeCents: 100_000, maxFeeCents: 200_000 })).points, 1);
  assert.ok(scoreMatch(facts({ feeCents: 300_000, maxFeeCents: 200_000 })).points < 0);
  assert.equal(scoreMatch(facts({ maxFeeCents: 200_000 })).points, 0);
});
test("method she needs: offered, not offered, not listed", () => {
  assert.equal(scoreMatch(facts({ methodWanted: "frozen", methods: ["frozen"] })).points, 1);
  assert.ok(scoreMatch(facts({ methodWanted: "frozen", methods: ["live_cover"] })).points < 0);
  assert.equal(scoreMatch(facts({ methodWanted: "frozen", methods: [] })).points, 0);
});
test("state and live foal guarantee", () => {
  assert.equal(scoreMatch(facts({ stateWanted: "TX", state: "TX", liveFoal: true })).points, 2);
  assert.equal(scoreMatch(facts({ stateWanted: "TX" })).points, 0);
});
test("published results are labelled as what we hold, and none is not a mark against", () => {
  const s = scoreMatch(facts({ progeny: { ran: 3, earners: 2, earned: 1500 } }));
  assert.equal(s.points, 2);
  assert.match(words(s), /Published results we hold: 3 foals have run, 2 earned \$1,500/);
  assert.equal(scoreMatch(facts({ progeny: { ran: 0, earners: 0, earned: 0 } })).points, 0);
  assert.match(words(scoreMatch(facts())), /couldn't be read/);
});

const row = (horse, dam, money, o = {}) => ({ horse, dam, money, discipline: "Barrel racing", results: 1, best_place: null, ...o });

test("one foal from two sources is one foal and its money is not doubled", () => {
  const f = mergeFoals([row("Sample One", "Dam A", 500, { best_place: 3 }), row("SAMPLE ONE", null, 400, { best_place: 1 }), row("Sample One", null, 100, { discipline: "Reining" })]);
  assert.equal(f.length, 1);
  assert.equal(f[0].money, 600);
  assert.equal(f[0].bestPlace, 1);
});
test("a cross is the foals whose dam is by her sire, against dams by other horses", () => {
  const foals = mergeFoals([row("A", "Mare 1", 100, { best_place: 2 }), row("B", "Mare 2", 0), row("C", "Mare 3", 50), row("D", "Mare 4", 900)]);
  const sires = new Map([["MARE 1", "OLD SIRE"], ["MARE 2", "OLD SIRE"], ["MARE 3", "ELSE"]]);
  const r = crossRecord(foals, sires, "Old Sire", 3);
  assert.deepEqual([r.cross.foals, r.cross.earners, r.cross.earned, r.cross.bestPlace], [2, 1, 100, 2]);
  assert.equal(r.others.foals, 1);
  assert.equal(r.tooFew, true);
  assert.equal(crossRecord(foals, sires, "Old Sire", 2).tooFew, false);
});
test("dams are looked up once each, highest earning foals first, up to the cap", () => {
  const foals = mergeFoals([row("A", "Mare 1", 100), row("B", "MARE 1", 90), row("C", "Mare 2", 500), row("D", null, 5), row("E", "Mare 3", 1)]);
  assert.deepEqual(damsToCheck(foals, 2), { check: ["Mare 2", "Mare 1"], total: 3 });
});
test("value report adds up by discipline and averages per earner", () => {
  const v = progenyValue([row("A", null, 100), row("B", null, 300), row("C", null, null), row("A", null, 50, { discipline: "Reining" })]);
  assert.deepEqual([v.total.foals, v.total.earners, v.total.earned, v.total.average], [3, 2, 450, 225]);
  assert.deepEqual(v.disciplines.map((d) => [d.discipline, d.foals, d.earned]), [["Barrel racing", 3, 400], ["Reining", 1, 50]]);
});
test("programs list their years once, and only years with a sale show", () => {
  assert.deepEqual(programYears([{ program: "P", year: "2025" }, { program: "P", year: "2026" }, { program: "P", year: "2026" }]), [{ program: "P", years: ["2026", "2025"] }]);
  assert.deepEqual(soldYears([{ year: 2024, sold: 2 }, { year: 2025, sold: 0 }, { year: 2026, sold: 1 }]).map((r) => r.year), [2026, 2024]);
});
test("coming deadlines: within the days ahead, soon marked, the same program and day once", () => {
  const out = comingDeadlines({
    rows: [{ id: "r1", programId: "p1", program: "Crown", year: 2026, paid: "paid" }],
    own: [{ program_id: "p1", label: "Renewal", due_on: "2027-01-05", applies_year: null, cost: "$50" }, { program_id: "p1", label: "Old year", due_on: "2027-01-06", applies_year: 2020, cost: null }],
    listed: [{ program: "crown", label: "Renewal fee", due: "2027-01-05", cost: null, slug: "crown" }, { program: "Crown", label: "Late", due: "2027-03-01", cost: null, slug: "crown" }, { program: "Crown", label: "Far", due: "2028-01-01", cost: null, slug: "crown" }],
    today: "2026-12-26", ahead: 120, soon: 30,
  });
  assert.deepEqual(out.map((c) => [c.label, c.soon, c.paid]), [["Renewal", true, "paid"], ["Late", false, "paid"]]);
  assert.deepEqual(out[0].rows, ["r1"]);
});
