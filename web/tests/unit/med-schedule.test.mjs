// Unit tests for medicine schedules, series templates and competition clearance.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { doseTimes, graceHours, isMissed, summarizePlan, everyWords, doseRecordDetails } from "../../lib/med-schedule.ts";
import { MED_TEMPLATES, SOURCES, templateByKey, templateDefaults, sourcesFor } from "../../lib/med-templates.ts";
import { clearance, findWithdrawal, sameMedicine, WITHDRAWALS, ASK_YOUR_VET } from "../../lib/withdrawal.ts";

test("doseTimes steps by the hour gap", () => {
  const t = doseTimes("2026-12-16T13:00:00.000Z", 96, 7);
  assert.equal(t.length, 7);
  assert.equal(t[1], "2026-12-20T13:00:00.000Z");
  assert.equal(t[6], "2027-01-09T13:00:00.000Z");
  assert.deepEqual(doseTimes("bad", 24, 3), []);
  assert.equal(doseTimes("2026-12-16T13:00:00.000Z", 12, 5000).length, 1000);
});

test("grace is a quarter of the gap, 1 to 6 hours", () => {
  assert.equal(graceHours(2), 1);
  assert.equal(graceHours(12), 3);
  assert.equal(graceHours(24), 6);
  assert.equal(graceHours(168), 6);
});

test("missed dose: open and past its grace", () => {
  const d = { occursAt: "2026-12-16T13:00:00.000Z", status: "open" };
  assert.equal(isMissed(d, new Date("2026-12-16T18:59:00Z"), 24), false);
  assert.equal(isMissed(d, new Date("2026-12-16T19:01:00Z"), 24), true);
  assert.equal(isMissed({ ...d, status: "done" }, new Date("2027-01-01T00:00:00Z"), 24), false);
});

test("plan summary: next 3 doses, missed, given", () => {
  const mk = (no, at, status) => ({ no, occursAt: at, originalAt: at, status });
  const doses = [mk(1, "2026-12-14T13:00:00Z", "done"), mk(2, "2026-12-15T13:00:00Z", "open"), mk(3, "2026-12-16T13:00:00Z", "open"),
    mk(4, "2026-12-17T13:00:00Z", "open"), mk(5, "2026-12-18T13:00:00Z", "open"), mk(6, "2026-12-19T13:00:00Z", "open")];
  const s = summarizePlan(doses, 24, new Date("2026-12-16T12:00:00Z"), 3);
  assert.equal(s.given, 1);
  assert.equal(s.missed, 1);
  assert.equal(s.nextMissed.no, 2);
  assert.deepEqual(s.next.map((d) => d.no), [3, 4, 5]);
  assert.equal(s.finished, false);
  assert.equal(s.lastGivenAt, "2026-12-14T13:00:00Z");
  assert.equal(summarizePlan(doses.map((d) => ({ ...d, status: "done" })), 24, new Date(), 3).finished, true);
});

test("everyWords", () => {
  assert.equal(everyWords(24), "once a day");
  assert.equal(everyWords(96), "every 4 days");
  assert.equal(everyWords(8), "every 8 hours");
});

test("given-dose record details carry plan id and dose number", () => {
  const d = doseRecordDetails({ planId: "p1", doseNo: 3, drug: "Adequan i.m.", dose: 500, unit: "mg", givenBy: "Sam", givenAt: "2026-12-16T13:00:00Z", note: "left neck" });
  assert.equal(d.plan_id, "p1"); assert.equal(d.dose_no, 3); assert.equal(d.given_by, "Sam"); assert.equal(d.note, "left neck");
});

test("series match the label numbers", () => {
  const t = (k) => templateByKey(k);
  assert.deepEqual([t("adequan").dose, t("adequan").doses, t("adequan").everyHours, t("adequan").route], [500, 7, 96, "im"]); // FDA: 500 mg every 4 days, 7 doses
  assert.deepEqual([t("legend").dose, t("legend").doses, t("legend").everyHours, t("legend").route], [40, 3, 168, "iv"]);
  assert.deepEqual([t("pentosan").doses, t("pentosan").everyHours, t("pentosan").route], [4, 168, "im"]); // 21 CFR 522.1704
  assert.deepEqual([t("regumate").doses, t("regumate").everyHours], [15, 24]);
  assert.deepEqual([t("equioxx").doses, t("equioxx").everyHours], [14, 24]);
  assert.equal(t("bute").doses, 5);
  assert.equal(t("nothing"), null);
});

test("every template has a source with a link and a checked note; adequan fills 7 doses 4 days apart", () => {
  for (const tpl of MED_TEMPLATES) {
    const src = sourcesFor(tpl);
    assert.ok(src.length >= 1, tpl.key);
    for (const s of src) { assert.match(s.url, /^https:\/\//); assert.match(s.checked, /checked 2026-12-16/); }
    assert.ok(tpl.every === undefined);
    assert.ok(tpl.label.length > 10);
  }
  assert.ok(SOURCES.length >= 7);
  const d = templateDefaults(templateByKey("adequan"));
  assert.equal(d.doses, "7"); assert.equal(d.every, "96"); assert.equal(d.dose, "500");
  assert.match(templateDefaults(templateByKey("regumate")).notes, /gloves/);
});

test("cetirizine: allowed by USEF since July 27, 2026, so no wait; hydroxyzine still waits 10 days", () => {
  for (const name of ["Cetirizine", "Zyrtec", "cetirizine HCl 10 mg tablets", "Cetirizine (Zyrtec)"]) {
    const c = clearance(name, "2026-12-27", "2026-12-27");
    assert.equal(c.clear, true, name); assert.match(c.message, /allowed it in competition since July 27, 2026/); assert.match(c.message, /FEI events and endurance go by FEI's list, where it is still controlled/);
  }
  assert.match(clearance("Zyrtec", null, "2026-12-27").message, /allowed/);
  for (const name of ["Hydroxyzine", "Atarax", "hydroxyzine and cetirizine"]) assert.equal(clearance(name, "2026-12-27", "2026-12-27").daysLeft, 11, name);
});

test("a mix that holds more than the allowed medicine is never called clear", () => {
  for (const name of ["Zyrtec-D", "Zyrtec D 12 hour", "cetirizine/pseudoephedrine", "cetirizine + dexamethasone"]) assert.equal(clearance(name, "2026-12-01", "2026-12-27").message, ASK_YOUR_VET, name);
});

test("withdrawal: USEF detection times", () => {
  assert.equal(findWithdrawal("Bute paste").key, "phenylbutazone");
  assert.equal(findWithdrawal("Banamine").key, "flunixin");
  assert.equal(findWithdrawal("distribute"), null, "whole words only");
  assert.equal(findWithdrawal("Adequan i.m."), null);
  assert.equal(findWithdrawal("Equioxx (firocoxib)"), null);
  const c = clearance("Bute", "2026-12-16", "2026-12-17");
  assert.equal(c.known, true); assert.equal(c.days, 3); assert.equal(c.clearOn, "2026-12-20"); assert.equal(c.daysLeft, 3); assert.equal(c.clear, false);
  assert.equal(clearance("Bute", "2026-12-16", "2026-12-20").clear, true);
  assert.equal(clearance("Adequan", "2026-12-16", "2026-12-16").message, ASK_YOUR_VET);
  const by = Object.fromEntries(WITHDRAWALS.map((w) => [w.key, w.days]));
  assert.deepEqual([by.phenylbutazone, by.flunixin, by.acepromazine, by.detomidine, by.methylpred, by.triamcinolone, by.bisphosphonate, by.lidocaine, by.gabapentin], [3, 3, 7, 2, 14, 7, 28, 7, 14]);
});

test("clear is never said early: the day the wait runs out isn't clear, and a mix waits as long as its longest medicine", () => {
  // Bute at 11 at night on the 16th runs out at 11 at night on the 19th, so the 19th isn't clear.
  assert.equal(clearance("Bute", "2026-12-16", "2026-12-19").clear, false);
  assert.equal(clearance("Bute", "2026-12-16", "2026-12-20").clear, true);
  assert.equal(clearance("Bute and gabapentin", "2026-12-16", "2026-12-16").days, 14);
  assert.equal(clearance("gabapentin and bute", "2026-12-16", "2026-12-16").days, 14);
});
test("one medicine under two names is the same medicine", () => {
  for (const [a, b, same] of [["Bute", "Phenylbutazone paste", true], ["Banamine", "flunixin", true], ["Adequan", "adequan ", true], ["Bute", "Banamine", false], ["Adequan", "Legend", false], ["", "", false]]) assert.equal(sameMedicine(a, b), same, `${a} / ${b}`);
});
