// Unit tests for breeding: due dates and checks, Wright's inbreeding coefficient, foal color genetics, semen
// quality and foal milestones.   node --test tests/unit/breeding.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  averageCycle, checkPlan, countdown, dueFrom, foalHeat, foalMilestones, growthWords, iggFlag, lastBred, nextCheck, nextHeat,
  semenQuality, typicalWeight,
} from "../../lib/breeding/dates.ts";
import { analyseCross, buildGraph, coiOf, nickNote, normName, pct } from "../../lib/breeding/inbreeding.ts";
import { baseColorName, chanceText, crossLocus, foalColors, guessColor } from "../../lib/breeding/color.ts";

// ---------- Dates ----------

test("due date is 340 days after the last breeding, range 320 to 370", () => {
  assert.equal(lastBred(["2026-04-02", "2026-04-04", "bad", null]), "2026-04-04");
  const d = dueFrom("2026-04-04");
  assert.equal(d.due, "2027-03-10");
  assert.equal(d.early, "2027-02-18");
  assert.equal(d.late, "2027-04-09");
  assert.equal(d.foalWatch, d.early);
});

test("countdown words and phases", () => {
  assert.equal(countdown("2026-04-04", "2026-12-16").words, "84 days to go");
  assert.equal(countdown("2026-04-04", "2026-12-16").phase, "late");
  assert.equal(countdown("2026-04-04", "2027-03-09").words, "Due tomorrow");
  assert.equal(countdown("2026-04-04", "2027-03-10").words, "Due today");
  assert.equal(countdown("2026-04-04", "2027-02-20").phase, "foal_watch");
  assert.equal(countdown("2026-04-04", "2027-03-12").words, "2 days past the due date");
  assert.equal(countdown("2026-04-04", "2027-04-12").phase, "past_range");
  assert.equal(countdown("2026-11-30", "2026-12-16").phase, "early");
});

test("check plan: 14, 30, 45 and 60 days, then shots; next check skips logged ones", () => {
  const plan = checkPlan("2026-05-01");
  assert.deepEqual(plan.slice(0, 4).map((c) => c.on), ["2026-05-15", "2026-05-31", "2026-06-15", "2026-06-30"]);
  assert.equal(plan.at(-1).key, "pre");
  assert.equal(nextCheck("2026-05-01", [], "2026-05-10").key, "d14");
  assert.equal(nextCheck("2026-05-01", [15], "2026-05-20").key, "d30");
  assert.equal(nextCheck("2026-05-01", [15, 29, 61], "2026-07-01"), null);
});

test("heat cycles: next heat 21 days on, rolls forward, average from logs", () => {
  assert.equal(nextHeat("2026-12-01", "2026-12-05").on, "2026-12-22");
  assert.equal(nextHeat("2026-10-01", "2026-12-16").on, "2026-12-24");
  assert.equal(averageCycle(["2026-03-01", "2026-03-22", "2026-04-13"]), 22);
  assert.equal(averageCycle(["2026-03-01"]), null);
  assert.deepEqual(foalHeat("2027-03-01"), { from: "2027-03-08", to: "2027-03-13" });
});

test("foal milestones, IgG flags and growth line", () => {
  const m = foalMilestones("2027-03-01");
  assert.equal(m.find((x) => x.key === "igg").on, "2027-03-02");
  assert.equal(iggFlag(900).level, "good");
  assert.equal(iggFlag(600).level, "partial");
  assert.equal(iggFlag(300).level, "low");
  assert.equal(typicalWeight(0, 1100), 110);
  assert.equal(typicalWeight(12, 1000), 660);
  assert.equal(typicalWeight(5, 1000), 410);
  assert.equal(growthWords(700, 660), "On the typical line");
  assert.equal(growthWords(500, 660), "24% under the typical line");
});

test("semen quality flags against common guidance", () => {
  assert.equal(semenQuality({ kind: "fresh_cooled", motilityPct: 55, arrivalTempF: 41, concentrationMPerMl: 50, volumeMl: 30 }).level, "ok");
  assert.equal(semenQuality({ kind: "fresh_cooled", motilityPct: 25 }).level, "watch");
  assert.equal(semenQuality({ kind: "fresh_cooled", motilityPct: 15 }).level, "low");
  assert.equal(semenQuality({ kind: "fresh_cooled", motilityPct: 60, arrivalTempF: 58 }).level, "low");
  assert.equal(semenQuality({ kind: "frozen", motilityPct: 35, arrivalTempF: 58 }).level, "ok");
  assert.match(semenQuality({ kind: "fresh_cooled" }).points[0], /Add motility/);
});

// ---------- Wright's coefficient of inbreeding ----------

const ped = (obj) => Object.entries(obj).map(([path, name]) => ({ path, name }));

test("textbook: half-brother x half-sister (shared sire) gives 12.5%", () => {
  const a = analyseCross("SIRE X", ped({ S: "COMMON SIRE", D: "MARE ONE" }), "DAM Y", ped({ S: "COMMON SIRE", D: "MARE TWO" }));
  assert.equal(a.coi, 0.125);
  assert.equal(a.common.length, 1);
  assert.equal(a.common[0].name, "COMMON SIRE");
  assert.deepEqual(a.common[0].sirePaths, ["S"]);
  assert.equal(pct(a.coi), "12.50%");
});

test("textbook: full brother x full sister gives 25%, first cousins 6.25%, parent x offspring 25%", () => {
  const full = analyseCross("BRO", ped({ S: "PA", D: "MA" }), "SIS", ped({ S: "PA", D: "MA" }));
  assert.equal(full.coi, 0.25);
  const cousins = analyseCross("C1", ped({ S: "U1", D: "A1", SS: "GPA", SD: "GMA" }), "C2", ped({ S: "U2", D: "A2", DS: "GPA", DD: "GMA" }));
  assert.equal(cousins.coi, 0.0625);
  const po = analyseCross("STUD", ped({ S: "S1", D: "D1" }), "HIS DAUGHTER", ped({ S: "STUD", D: "OTHER", SS: "S1", SD: "D1" }));
  assert.equal(po.coi, 0.25);
});

test("Wright counts the common ancestor's own inbreeding (1 + F_A) and ignores paths through it to its parents", () => {
  // A is out of full siblings (F_A = 0.25). Half-sib mating on A: 1/8 * 1.25 = 0.15625.
  const a = analyseCross("X", ped({ S: "A", D: "M1", SS: "P", SD: "Q", SSS: "GP", SSD: "GM", SDS: "GP", SDD: "GM" }),
    "Y", ped({ S: "A", D: "M2", SS: "P", SD: "Q", SSS: "GP", SSD: "GM", SDS: "GP", SDD: "GM" }));
  assert.equal(a.coi, 0.15625);
  assert.equal(a.common[0].name, "A");
});

test("graph helpers: names are normalized and an outcross is 0%", () => {
  assert.equal(normName(" Doc's  Lynx "), "DOCS LYNX");
  const g = buildGraph(new Map([["S", "A"], ["D", "B"], ["SS", "C"]]));
  assert.deepEqual(g.get("A"), { sire: "C", dam: null });
  assert.equal(coiOf("A", "B", g).f, 0);
  const out = analyseCross("SAMPLE LONE CREEK", ped({ S: "X1", D: "X2" }), "LADY", ped({ S: "Y1", D: "Y2" }));
  assert.equal(out.coi, 0);
  assert.match(nickNote(out, "SAMPLE LONE CREEK", "LADY").headline, /outcross/i);
  const line = analyseCross("S1", ped({ S: "A", D: "B", SSS: "SAMPLE QUIET BLAZE" }), "D1", ped({ S: "C", D: "E", DDS: "SAMPLE QUIET BLAZE" }));
  assert.equal(line.coi, Math.pow(0.5, 7));
  assert.match(nickNote(line, "S1", "D1").headline, /Light line-breeding on SAMPLE QUIET BLAZE/);
});

// ---------- Foal color ----------

const horse = (color, patterns = {}, tests = {}) => ({ color, patterns, tests });
const chances = (r) => Object.fromEntries(r.outcomes.map((o) => [o.name, Math.round(o.chance * 1000) / 1000]));

test("chestnut x chestnut = 100% chestnut", () => {
  const r = foalColors(horse("chestnut"), horse("chestnut"));
  assert.deepEqual(chances(r), { chestnut: 1 });
});

test("palomino x palomino = 25% chestnut, 50% palomino, 25% cremello", () => {
  const r = foalColors(horse("palomino"), horse("palomino"));
  assert.deepEqual(chances(r), { palomino: 0.5, chestnut: 0.25, cremello: 0.25 });
});

test("bay (tested E/e, A/A) x chestnut = 50% bay, 50% chestnut", () => {
  const r = foalColors(horse("bay", {}, { E: 1, A: 2 }), horse("chestnut"));
  assert.deepEqual(chances(r), { bay: 0.5, chestnut: 0.5 });
  const bay = r.outcomes.find((o) => o.name === "bay");
  assert.match(bay.genotypes[0].text, /^E\/e A\//);
});

test("bay E/e A/a x chestnut e/e a/a = 50% chestnut, 25% bay, 25% black", () => {
  const r = foalColors(horse("bay", {}, { E: 1, A: 1 }), horse("chestnut", {}, { A: 0 }));
  assert.deepEqual(chances(r), { chestnut: 0.5, bay: 0.25, black: 0.25 });
});

test("cremello x chestnut = 100% palomino; buckskin x black tests", () => {
  assert.deepEqual(chances(foalColors(horse("cremello"), horse("chestnut"))), { palomino: 1 });
  const r = foalColors(horse("buckskin", {}, { E: 2, A: 1 }), horse("black", {}, { E: 2 }));
  assert.deepEqual(chances(r), { bay: 0.25, black: 0.25, buckskin: 0.25, "smoky black": 0.25 });
});

test("frame overo x frame overo warns of lethal white (25% O/O)", () => {
  const r = foalColors(horse("bay", { O: true }, { O: 1, E: 2, A: 2 }), horse("bay", { O: true }, { O: 1, E: 2, A: 2 }));
  const lethal = r.outcomes.find((o) => o.lethal);
  assert.ok(lethal);
  assert.equal(Math.round(lethal.chance * 100), 25);
  assert.match(r.warnings[0], /lethal white/);
  assert.equal(r.outcomes.at(-1).lethal, true);
  // Untested frame overos: a living frame is always O/n, so still 25%.
  const u = foalColors(horse("bay", { O: true }), horse("chestnut", { O: true }));
  assert.equal(Math.round(u.outcomes.find((o) => o.lethal).chance * 100), 25);
});

test("gray, tobiano and dun follow simple dominant odds", () => {
  const r = foalColors(horse("chestnut", { G: true }, { G: 1 }), horse("chestnut"));
  assert.deepEqual(chances(r), { chestnut: 0.5, "gray (born chestnut)": 0.5 });
  const t = foalColors(horse("chestnut", { To: true }, { To: 2 }), horse("chestnut"));
  assert.deepEqual(chances(t), { "chestnut tobiano": 1 });
  const d = foalColors(horse("grullo", {}, { E: 2, D: 2 }), horse("black", {}, { E: 2 }));
  assert.deepEqual(chances(d), { grullo: 1 });
});

test("unknown genes are filled in evenly from the color: untested bay x chestnut", () => {
  const r = foalColors(horse("bay"), horse("chestnut"));
  const c = chances(r);
  // E: bay is E/E or E/e (passes E 3/4); agouti: bay A/A or A/a, chestnut any of three.
  assert.equal(c.chestnut, 0.25);
  assert.ok(c.bay > c.black);
  assert.equal(Math.round((c.bay + c.black + c.chestnut) * 1000), 1000);
});

test("color names and helpers", () => {
  assert.equal(baseColorName({ E: 1, A: 1, Cr: 1, D: 1 }), "dunskin");
  assert.equal(baseColorName({ E: 1, A: 0, Z: 1 }), "silver black");
  assert.equal(baseColorName({ E: 0, Ch: 1 }), "gold champagne");
  assert.deepEqual(crossLocus([0, 1, 0], [0, 1, 0]), [0.25, 0.5, 0.25]);
  assert.equal(chanceText(0.125), "12.5%");
  assert.equal(chanceText(0.5), "50%");
  assert.deepEqual(guessColor("Sorrel"), { color: "chestnut", patterns: {} });
  assert.deepEqual(guessColor("Bay roan"), { color: "bay", patterns: { Rn: true } });
  assert.deepEqual(guessColor("Gray"), { color: "unknown", patterns: { G: true } });
});
