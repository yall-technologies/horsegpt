// NRC 2007 nutrient needs, supply from feeds, NSC check, goal weight, cost.
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, DE_KCAL_PER_KG, goalPlan, monthly, needs, NUTRIENT_SOURCES, planFromFeeds, readNutrients, supply, TYPICAL_FEEDS, WORK_DE_MULT } from "../../lib/nutrients.ts";

const feed = (o) => ({ name: "Hay", kind: "hay", lbPerDay: 20, dmPct: 87, deMcalLb: 0.9, cpPct: 13, nscPct: 9, caPct: 0.4, pPct: 0.2, ...o });

test("NRC numbers: 30.3, 33.3 and 36.3 kcal per kg, work multiples 1.2 to 1.9", () => {
  assert.deepEqual(DE_KCAL_PER_KG, { easy: 30.3, average: 33.3, hard: 36.3 });
  assert.deepEqual(WORK_DE_MULT, { maintenance: 1, light: 1.2, moderate: 1.4, heavy: 1.6, very_heavy: 1.9 });
});

test("a 500 kg horse at maintenance matches the NRC table: 16.7 Mcal, 630 g protein, 20 g Ca, 14 g P", () => {
  const n = needs(500 * 2.2046226218, "maintenance", "average");
  assert.equal(n.weightKg, 500);
  assert.equal(n.deMcal, 16.65);
  assert.equal(n.cpG, 631); // 1.26 g per kg; exactly 630 at 1,100 lb (see below)
  assert.equal(n.caG, 20);
  assert.equal(n.pG, 14);
});

test("easy and hard keepers, and work", () => {
  const w = 1000;
  const easy = needs(w, "maintenance", "easy").deMcal, avg = needs(w, "maintenance", "average").deMcal, hard = needs(w, "maintenance", "hard").deMcal;
  assert.ok(easy < avg && avg < hard);
  assert.equal(easy, 13.74); // 453.59 kg x 30.3
  assert.ok(Math.abs(needs(w, "moderate", "average").deMcal - avg * 1.4) < 0.02);
  // protein for 1,100 lb horse by work (Mississippi State, NRC 2007)
  assert.deepEqual(["maintenance", "light", "moderate", "heavy", "very_heavy"].map((k) => needs(1100, k).cpG), [630, 699, 768, 862, 1004]);
});

test("salt from sodium: 500 kg at rest about 26 to 38 g; strenuous about 231 g", () => {
  const rest = needs(500 * 2.2046226218, "maintenance").saltG;
  assert.deepEqual(rest, { low: 26, high: 38 });
  assert.equal(needs(500 * 2.2046226218, "very_heavy").saltG.high, 231);
});

test("supply adds up dry matter, energy, protein, minerals", () => {
  const s = supply([feed({ lbPerDay: 20 })]);
  assert.equal(s.dmLb, 17.4); // 20 x .87
  assert.equal(s.deMcal, 15.66); // 17.4 x .9
  assert.equal(s.cpG, Math.round(17.4 * 0.13 * 453.59237));
  assert.equal(s.caG, Math.round(17.4 * 0.004 * 453.59237 * 10) / 10);
  assert.equal(s.nscPct, 9);
  assert.equal(s.forageAsFedLb, 20);
});

test("supply against need: under, on target, over; protein and minerals are minimums", () => {
  const n = { deMcal: 16, cpG: 600, caG: 20, pG: 14 };
  const c = check(n, supply([feed({ lbPerDay: 20 })]), { weightLb: 1000, sensitive: false });
  assert.equal(c.rows[0].status, "ok"); // 15.66 / 16 = 98 percent: on target
  assert.equal(c.rows[0].pct, 98);
});
test("energy bands", () => {
  const n = { deMcal: 10, cpG: 1, caG: 1, pG: 1 };
  const at = (de) => check(n, { dmLb: 10, deMcal: de, cpG: 100, caG: 5, pG: 3, nscPct: null, nscMissing: [], forageAsFedLb: 20, costPerDay: null, costMissing: [] }, { weightLb: 1000, sensitive: false }).rows[0].status;
  assert.equal(at(8.9), "under");
  assert.equal(at(9), "ok");
  assert.equal(at(11), "ok");
  assert.equal(at(11.1), "over");
  const prot = check({ deMcal: 10, cpG: 600, caG: 20, pG: 14 }, { dmLb: 10, deMcal: 10, cpG: 599, caG: 20, pG: 13.9, nscPct: null, nscMissing: [], forageAsFedLb: 20, costPerDay: null, costMissing: [] }, { weightLb: 1000, sensitive: false });
  assert.deepEqual(prot.rows.slice(1).map((r) => r.status), ["under", "ok", "under"]);
});

test("calcium to phosphorus ratio: under 1 is flagged, 1.5 and up is good", () => {
  const sup = (ca, p) => ({ dmLb: 10, deMcal: 10, cpG: 1, caG: ca, pG: p, nscPct: null, nscMissing: [], forageAsFedLb: 20, costPerDay: null, costMissing: [] });
  const n = { deMcal: 10, cpG: 1, caG: 1, pG: 1 };
  assert.equal(check(n, sup(10, 12), { weightLb: 1000, sensitive: false }).caP.status, "low");
  assert.equal(check(n, sup(12, 10), { weightLb: 1000, sensitive: false }).caP.status, "ok");
  assert.equal(check(n, sup(15, 10), { weightLb: 1000, sensitive: false }).caP.status, "good");
  assert.equal(check(n, sup(15, 0), { weightLb: 1000, sensitive: false }).caP.status, "unknown");
  // real hays: grass hay + oats is Ca-short; add alfalfa to fix
  const grassOats = supply([feed({ lbPerDay: 15 }), feed({ name: "Oats", kind: "grain", lbPerDay: 6, dmPct: 89, deMcalLb: 1.5, cpPct: 13.6, caPct: 0.07, pPct: 0.3, nscPct: 40 })]);
  assert.ok(grassOats.caG / grassOats.pG >= 1);
});

test("sugar check: 10 to 12 percent or less is safe, over 12 is flagged", () => {
  const n = { deMcal: 10, cpG: 1, caG: 1, pG: 1 };
  const nsc = (pct, sensitive = true) => check(n, supply([feed({ nscPct: pct })]), { weightLb: 1000, sensitive }).nsc;
  assert.equal(nsc(9).status, "ok");
  assert.equal(nsc(10).status, "ok");
  assert.equal(nsc(11).status, "border");
  assert.equal(nsc(12).status, "border");
  assert.equal(nsc(12.1).status, "high");
  assert.equal(nsc(20, false).status, "off");
  assert.equal(nsc(null).status, "unknown");
  assert.match(nsc(null).plain, /hay test/);
  assert.ok(check(n, supply([feed({ nscPct: 20 })]), { weightLb: 1000, sensitive: true }).warnings.some((w) => /too high/.test(w)));
});

test("NSC is the dry-matter weighted average of the whole diet", () => {
  const s = supply([feed({ lbPerDay: 10, dmPct: 90, nscPct: 8 }), feed({ name: "Grain", kind: "grain", lbPerDay: 2, dmPct: 90, nscPct: 38 })]);
  assert.equal(s.nscPct, Math.round(((9 * 8 + 1.8 * 38) / 10.8) * 10) / 10);
});

test("warnings: too much dry matter, too little hay", () => {
  const n = { deMcal: 10, cpG: 1, caG: 1, pG: 1 };
  assert.ok(check(n, supply([feed({ lbPerDay: 40 })]), { weightLb: 1000, sensitive: false }).warnings.some((w) => /3%|of body weight in dry matter/.test(w)));
  assert.ok(check(n, supply([feed({ lbPerDay: 8 })]), { weightLb: 1000, sensitive: false }).warnings.some((w) => /Less than 1.5%/.test(w)));
  assert.ok(!check(n, supply([feed({ lbPerDay: 20 })]), { weightLb: 1000, sensitive: false }).warnings.some((w) => /Less than 1.5%/.test(w)));
});

test("target weight: gain uses 20 Mcal per kg and 16 to 20 kg per body condition point", () => {
  const g = goalPlan(1000, 1000 + 2.2046226218 * 20, 10, "light", "average");
  assert.equal(g.ok, true);
  assert.equal(g.mode, "gain");
  assert.equal(g.kgChange, 20);
  assert.equal(g.extraMcal, 5.71); // 20 kg x 20 Mcal / 70 days
  assert.deepEqual(g.bcsPoints, { low: 1, high: 1.3 });
  assert.equal(g.deMcal, Math.round((needs(1000, "light").deMcal + 5.71) * 100) / 100);
  assert.equal(goalPlan(1000, 1000, 10, "light", "average").mode, "hold");
  assert.equal(goalPlan(1000, 1100, 0, "light", "average").ok, false);
  assert.equal(goalPlan(0, 1100, 4, "light", "average").ok, false);
});

test("target weight: losing feeds for the target weight and says not to cut hay", () => {
  const g = goalPlan(1200, 1100, 12, "maintenance", "easy");
  assert.equal(g.mode, "lose");
  assert.equal(g.deMcal, needs(1100, "maintenance", "easy").deMcal);
  assert.ok(g.extraMcal < 0);
  assert.ok(g.notes.some((n) => /1.5 percent/.test(n)));
});

test("cost: per bale or bag, per day and per month", () => {
  const s = supply([feed({ lbPerDay: 20, price: 12, packageLb: 50 }), feed({ name: "Grain", kind: "grain", lbPerDay: 4, price: 20, packageLb: 50 })]);
  assert.equal(s.costPerDay, 6.4); // 20/50*12 = 4.8 ; 4/50*20 = 1.6
  assert.equal(monthly(s.costPerDay), 192);
  assert.equal(monthly(null), null);
  const none = supply([feed({})]);
  assert.equal(none.costPerDay, null);
  assert.deepEqual(none.costMissing, ["Hay"]);
});

test("saved plan items: per meal amounts with nutrients, and they read back", () => {
  const items = planFromFeeds([feed({ lbPerDay: 20, price: 12, packageLb: 50 }), feed({ name: "  ", lbPerDay: 3 }), feed({ name: "Oats", kind: "grain", lbPerDay: 0 })], 2);
  assert.equal(items.length, 1);
  assert.equal(items[0].amount, 10);
  assert.equal(items[0].nutrients.cp_pct, 13);
  const back = readNutrients(items[0].nutrients);
  assert.equal(back.deMcalLb, 0.9);
  assert.equal(back.price, 12);
  assert.equal(readNutrients({ cp_pct: 1 }), null);
  assert.equal(readNutrients(null), null);
});

test("typical feeds are the Oklahoma State values and have no invented NSC", () => {
  const hay = TYPICAL_FEEDS.find((f) => f.key === "grass_hay");
  assert.deepEqual([hay.dmPct, hay.deMcalLb, hay.cpPct, hay.caPct, hay.pPct], [87, 0.9, 13, 0.4, 0.2]);
  const alf = TYPICAL_FEEDS.find((f) => f.key === "legume_hay");
  assert.deepEqual([alf.dmPct, alf.deMcalLb, alf.cpPct, alf.caPct, alf.pPct], [84, 1.2, 20, 1.5, 0.3]);
  assert.ok(TYPICAL_FEEDS.every((f) => f.nscPct === null));
});

test("every source says what it supports", () => {
  for (const s of NUTRIENT_SOURCES) { assert.match(s.href, /^https:\/\//); assert.ok(s.supports.length > 10); assert.match(s.checked, /checked 2026-12-16/); }
});
