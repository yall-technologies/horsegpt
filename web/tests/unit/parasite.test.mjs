// Unit tests for fecal-egg-count deworming and vaccine and Coggins dates.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseEpg, classifyFec, fecPlan, reductionPercent, reductionWords, recheckOn, SOURCES as PS, HIGH_ABOVE, LOW_BELOW } from "../../lib/parasite.ts";
import { VACCINES, CORE, RISK_BASED, vaccineStatus, vaccineByKey, vaccinesIn, cogginsExpiry, cogginsStatus, SOURCES as VS } from "../../lib/vaccines.ts";

test("shedder groups: over 500 high, under 200 low", () => {
  assert.equal(HIGH_ABOVE, 500); assert.equal(LOW_BELOW, 200);
  assert.equal(classifyFec(0), "low"); assert.equal(classifyFec(199), "low");
  assert.equal(classifyFec(200), "moderate"); assert.equal(classifyFec(500), "moderate");
  assert.equal(classifyFec(501), "high"); assert.equal(classifyFec(-1), null); assert.equal(classifyFec(NaN), null);
});

test("fec plan: next dates by group", () => {
  const base = { lastFecOn: "2026-06-01", lastDewormOn: "2026-06-02", ageYears: 10, today: "2026-12-16" };
  assert.equal(fecPlan({ ...base, lastEpg: 100 }).nextDewormOn, "2027-06-02");
  assert.equal(fecPlan({ ...base, lastEpg: 300 }).nextDewormOn, "2026-12-02");
  assert.equal(fecPlan({ ...base, lastEpg: 900 }).nextDewormOn, "2026-09-02");
  assert.equal(fecPlan({ ...base, lastEpg: 900 }).shedder, "high");
  const none = fecPlan({ lastEpg: null, lastFecOn: null, lastDewormOn: null, ageYears: 10, today: "2026-12-16" });
  assert.equal(none.shedder, null); assert.match(none.words, /fecal egg count/);
  const foal = fecPlan({ ...base, lastEpg: 900, ageYears: 2 });
  assert.equal(foal.youngHorse, true); assert.equal(foal.nextDewormOn, null);
});

test("recheck and reduction", () => {
  assert.equal(recheckOn("2026-12-16"), "2026-12-30");
  assert.equal(reductionPercent(800, 20), 97.5);
  assert.equal(reductionPercent(0, 5), null);
  assert.match(reductionWords(97.5), /worked as expected/);
  assert.match(reductionWords(80), /resistant/);
  assert.match(reductionWords(95), /resistant/, "exactly 95 is not more than 95");
});

test("sources are real links", () => {
  for (const s of [...PS, ...VS]) { assert.match(s.url, /^https:\/\//); assert.match(s.checked, /2026-12-16/); }
});

test("core vaccines are the four AAEP core; rest are risk-based", () => {
  assert.deepEqual(CORE.map((v) => v.key), ["tetanus", "eee_wee", "wnv", "rabies"]);
  assert.ok(RISK_BASED.length >= 7 && RISK_BASED.every((v) => !v.core));
  assert.equal(VACCINES.every((v) => v.boosterMonths > 0), true);
});

test("vaccine status and short interval", () => {
  const wnv = vaccineByKey("wnv");
  assert.equal(vaccineStatus(wnv, null, "2026-12-16").state, "never");
  assert.equal(vaccineStatus(wnv, "2026-03-01", "2026-12-16").state, "ok");
  assert.equal(vaccineStatus(wnv, "2026-03-01", "2026-12-16").dueOn, "2027-03-01");
  assert.equal(vaccineStatus(wnv, "2026-03-01", "2026-12-16", true).dueOn, "2026-09-01");
  assert.equal(vaccineStatus(wnv, "2026-03-01", "2026-12-16", true).state, "overdue");
  assert.equal(vaccineStatus(wnv, "2025-12-30", "2026-12-16").state, "soon");
  assert.equal(vaccineByKey("phf").boosterMonths, 6);
});

test("vaccinesIn reads product names", () => {
  assert.deepEqual(vaccinesIn("Rabies"), ["rabies"]);
  assert.ok(vaccinesIn("West Nile").includes("wnv"));
  assert.deepEqual(vaccinesIn("lunch"), []);
  const five = vaccinesIn("5-way");
  assert.ok(["tetanus", "eee_wee", "wnv", "influenza", "ehv"].every((k) => five.includes(k)));
});

test("coggins: a year, soon in 45 days", () => {
  assert.equal(cogginsExpiry("2026-03-15"), "2027-03-15");
  assert.equal(cogginsStatus("2026-03-15", "2026-12-16", 45, { result: "Negative" }).state, "ok");
  assert.equal(cogginsStatus("2026-01-20", "2026-12-16", 45, { result: "Negative" }).state, "soon");
  assert.equal(cogginsStatus("2025-11-01", "2026-12-16").state, "expired");
  assert.equal(cogginsExpiry("2024-02-29"), "2025-02-28");
});

test("eggs per gram from typed text", () => {
  assert.equal(parseEpg("250 eggs per gram"), 250);
  assert.equal(parseEpg("EPG 1,150"), 1150);
  assert.equal(parseEpg("0"), 0);
  assert.equal(parseEpg("negative"), null);
  assert.equal(parseEpg(null), null);
});
