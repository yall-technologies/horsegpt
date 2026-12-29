// Unit tests for tapers, refills, double doses and the shot form.   node --test tests/unit/horse-health-medicine.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readStages, slotAfter, stageStarts } from "../../src/features/horse-health/domain/stages.ts";
import { supplyOf, supplyWords } from "../../src/features/horse-health/domain/supply.ts";
import { coursePart } from "../../src/features/horse-health/domain/courses.ts";
import { doseQuestion, justGiven, NOT_CHECKED, startWarnings } from "../../src/features/horse-health/domain/drug-check.ts";
import { nextDue, readShot, shotWords } from "../../src/features/horse-health/domain/shot-entry.ts";
import { VACCINES } from "../../lib/vaccines.ts";
import { EGG_LINES } from "../../lib/parasite.ts";

const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x); return f; };
const RULES = { vaccines: VACCINES, vaccineSoonDays: 30, cogginsSoonDays: 30, cogginsMonths: 12, eggs: EGG_LINES };
const NSAID = { key: "nsaid", label: "Pain relievers (NSAIDs)", match: ["phenylbutazone", "bute", "flunixin", "banamine"], words: "Two of these together can hurt the stomach and kidneys. Ask your vet." };

test("each step starts when the one before it ends", () => {
  assert.deepEqual(slotAfter({ date: "2026-12-30", time: "19:00" }, { doses: 4, everyHours: 12 }), { date: "2027-01-01", time: "19:00" });
  assert.deepEqual(slotAfter({ date: "2026-12-30", time: "19:00" }, { doses: 1, everyHours: 8 }), { date: "2026-12-31", time: "03:00" });
  assert.deepEqual(stageStarts({ date: "2026-12-26", time: "07:00" }, [{ doses: 2, everyHours: 24 }, { doses: 3, everyHours: 24 }, { doses: 1, everyHours: 24 }]).map((s) => s.date), ["2026-12-26", "2026-12-28", "2026-12-31"]);
});
test("steps are read from the form in order, and a bad one is refused", () => {
  assert.deepEqual(readStages(form({ dose: ["2", "1,5"], doses: ["2", "3"], every: ["12", "24"] })), [{ dose: 2, doses: 2, everyHours: 12 }, { dose: 1.5, doses: 3, everyHours: 24 }]);
  assert.match(readStages(form({ dose: "2", doses: "0", every: "12" })), /between 1/);
  assert.match(readStages(form({ dose: "2", doses: "2", every: "900" })), /hours apart/);
  assert.match(readStages(form({ dose: "-1", doses: "2", every: "12" })), /more than 0/);
});
test("a refill is only called for when what's left won't finish the course", () => {
  assert.equal(supplyOf({ onHand: null, given: 1, open: 5, refillAt: 5 }), null);
  assert.deepEqual(supplyOf({ onHand: 10, given: 6, open: 8, refillAt: 5 }), { left: 4, needed: 8, low: true });
  assert.equal(supplyOf({ onHand: 10, given: 6, open: 4, refillAt: 5 })?.low, false);
  assert.match(supplyWords({ left: 4, needed: 8, low: true }), /4 doses on hand and 8 still to give\. Time for a refill/);
  assert.match(supplyWords({ left: 1, needed: 1, low: false }), /^1 dose on hand, enough/);
});
test("a course counts its doses across every step", () => {
  const plan = (id, stage, onHand = null) => ({ id, courseId: "c", stage, onHand });
  const plans = [plan("b", 2), plan("a", 1, 6), { id: "z", courseId: null, stage: null, onHand: null }];
  const doses = new Map([["a", [{ status: "done" }, { status: "done" }]], ["b", [{ status: "done" }, { status: "open" }, { status: "skipped" }, { status: "open" }]]]);
  const part = coursePart(plans[0], plans, doses, 5);
  assert.deepEqual(part, { step: { no: 2, of: 2 }, supply: { left: 3, needed: 2, low: false }, count: { planId: "a", given: 3 } });
  assert.equal(coursePart(plans[2], plans, doses, 5).step, null);
});
test("starting a medicine twice, or two of one kind, is said out loud", () => {
  const on = [{ drug: "Bute (phenylbutazone)", since: "on a plan that isn't finished" }];
  assert.match(startWarnings("bute (phenylbutazone)", { rows: on, failed: false }, [NSAID])[0], /doubles the dose/);
  assert.match(startWarnings("Banamine paste", { rows: on, failed: false }, [NSAID])[0], /Already on Bute .*stomach and kidneys/);
  assert.deepEqual(startWarnings("Adequan i.m.", { rows: on, failed: false }, [NSAID]), []);
});
test("a dose given less than half its gap ago stops the next one", () => {
  const given = [{ drug: "Bute", at: "2026-12-26T12:00:00Z", by: "Sample Person" }];
  assert.equal(justGiven("bute", 12, "2026-12-26T14:00:00Z", given)?.by, "Sample Person");
  assert.equal(justGiven("bute", 12, "2026-12-26T19:00:00Z", given), null);
  assert.equal(justGiven("Banamine", 12, "2026-12-26T14:00:00Z", given), null);
});
test("the next shot is due by the shortest vaccine in it", () => {
  const s = readShot(form({ kind: "vaccine", date: "2026-12-01", vaccine: ["rabies", "phf", "made-up"] }), "2026-12-26", RULES);
  assert.deepEqual(s.vaccineKeys, ["rabies", "phf"]);
  assert.equal(nextDue("h", s, [], null, RULES), "2027-06-01");
  assert.match(readShot(form({ kind: "vaccine" }), "2026-12-26", RULES), /Tick which/);
  assert.match(readShot(form({ kind: "coggins", date: "2026-12-01" }), "2026-12-26", RULES), /what the lab said/);
  assert.match(readShot(form({ kind: "coggins", date: "2027-02-01" }), "2026-12-26", RULES), /future/);
});
test("a positive Coggins has no next one and says what to do", () => {
  const s = readShot(form({ kind: "coggins", date: "2026-12-01", result: "Positive" }), "2026-12-26", RULES);
  assert.equal(nextDue("h", s, [], null, RULES), null);
  assert.match(shotWords("h", s, [], null, RULES), /can't travel or show/);
  const ok = readShot(form({ kind: "coggins", date: "2026-12-01", result: "Negative" }), "2026-12-26", RULES);
  assert.equal(nextDue("h", ok, [], null, RULES), "2027-12-01");
});
test("an egg count after deworming says whether the dewormer worked", () => {
  const before = [{ horseId: "h", kind: "deworm", on: "2026-12-01", title: null, details: null }, { horseId: "h", kind: "fecal_count", on: "2026-11-25", title: null, details: { epg: 800 } }];
  const s = readShot(form({ kind: "fecal_count", date: "2026-12-15", epg: "200" }), "2026-12-26", RULES);
  assert.match(shotWords("h", s, before, null, RULES), /Moderate shedder\. 75% fewer eggs: less than the 95%/);
});

test("a list that didn't load asks before anything is saved, and a double dose is still said first", () => {
  const given = [{ drug: "Bute", at: "2026-12-26T12:00:00Z", by: "Sample Person" }], at = "2026-12-26T14:00:00Z", time = () => "noon";
  assert.deepEqual(startWarnings("Adequan i.m.", { rows: [], failed: true }, []), [NOT_CHECKED]);
  assert.equal(doseQuestion("bute", 12, at, { rows: [], failed: true }, time), NOT_CHECKED);
  assert.match(doseQuestion("bute", 12, at, { rows: given, failed: true }, time), /Sample Person already gave bute at noon/);
  assert.equal(doseQuestion("bute", 12, at, { rows: [], failed: false }, time), null);
});
