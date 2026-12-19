// Unit tests for sale results, price/prospect scoring, the name check and online auction rules.
//   node --test tests/unit/sales.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { money, outcomeOf, platformLabel, sexLabel, cleanQuery, cleanYear } from "../../lib/sales/format.ts";
import { percentile, median, priceRanges, pickComparables, confidenceOf, prospectScore, sireSalesPoints, incentivePoints, damPoints, agePoints, ageAt } from "../../lib/sales/score.ts";
import { checkNameRules, suggestNames, normalizeName } from "../../lib/sales/names.ts";
import { nextMinimum, standingOf, countdown, dollarsToCents, bidProblem, phaseOf, isOpen, inSnipeWindow, staggeredEnd } from "../../lib/sales/auction.ts";

const row = (o) => ({ horse: "X", sire: "S", dam: null, sex: "F", foal_date: "2024", price: 10000, currency: "USD", sale_name: "Sale", sale_date: "2025-10-01",
  result_status: "Sold", source_platform: "heritageplace", source_url: null, ...o });

test("money keeps the currency (EUR for Arqana) and never converts", () => {
  assert.equal(money(12500, "USD"), "$12,500");
  assert.match(money(85000, "EUR"), /€85,000/);
  assert.equal(money(null, "USD"), "No price");
  assert.equal(money(500, "bogus"), "$500");
});

test("outcomeOf reads sold / RNA / out the many ways sale companies write them", () => {
  assert.equal(outcomeOf("Sold", 12500), "sold");
  assert.equal(outcomeOf("RNA", 9000), "rna");
  assert.equal(outcomeOf("Not Sold", 9000), "rna");
  assert.equal(outcomeOf("No Sale", null), "rna");
  assert.equal(outcomeOf("Out", null), "out");
  assert.equal(outcomeOf("Scratched", null), "out");
  assert.equal(outcomeOf(null, 4000), "sold");
  assert.equal(outcomeOf(null, null), "out");
});

test("labels and clean inputs", () => {
  assert.equal(platformLabel("arqana"), "Arqana");
  assert.equal(platformLabel("fasigtipton"), "Fasig-Tipton");
  assert.equal(sexLabel("F"), "Filly");
  assert.equal(sexLabel("GELDING"), "Gelding");
  assert.equal(cleanQuery("  fame%_guy  "), "fame guy");
  assert.equal(cleanYear("2025"), 2025);
  assert.equal(cleanYear("abc"), null);
});

test("percentile interpolates; median of even and odd lists", () => {
  assert.equal(percentile([], 50), null);
  assert.equal(percentile([7], 25), 7);
  assert.equal(median([1, 3, 2]), 2);
  assert.equal(median([10, 20, 30, 40]), 25);
  assert.equal(percentile([10, 20, 30, 40, 50], 25), 20);
  assert.equal(percentile([10, 20, 30, 40, 50], 75), 40);
});

test("priceRanges: sold rows only, one range per currency, sources listed", () => {
  const rows = [row({ price: 10000 }), row({ price: 20000 }), row({ price: 30000 }), row({ price: 5000, result_status: "RNA" }),
    row({ price: 90000, currency: "EUR", source_platform: "arqana" })];
  const r = priceRanges(rows);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0], { currency: "USD", count: 3, low: 15000, median: 20000, high: 25000, sources: ["heritageplace"] });
  assert.equal(r[1].currency, "EUR");
  assert.equal(r[1].count, 1);
});

test("pickComparables: sire first, grandsire only when too few sold, horse itself left out", () => {
  const bySire = [row({ horse: "A" }), row({ horse: "B", result_status: "RNA" }), row({ horse: "ME" })];
  const byGs = [row({ horse: "C", sire: "GS" }), row({ horse: "A" })];
  const c = pickComparables(bySire, byGs, "me");
  assert.deepEqual(c.map((x) => `${x.horse}:${x.tier}`), ["A:sire", "B:sire", "C:grandsire"]);
  const many = Array.from({ length: 6 }, (_, i) => row({ horse: `H${i}` }));
  assert.equal(pickComparables(many, byGs, null).every((x) => x.tier === "sire"), true);
});

test("confidence from sold comparables", () => {
  assert.equal(confidenceOf(0), "low");
  assert.equal(confidenceOf(4), "low");
  assert.equal(confidenceOf(5), "medium");
  assert.equal(confidenceOf(12), "high");
});

test("factor points", () => {
  assert.equal(sireSalesPoints(20000, 20000), 50);
  assert.equal(sireSalesPoints(40000, 20000), 100);
  assert.equal(sireSalesPoints(10000, 20000), 0);
  assert.equal(sireSalesPoints(null, 20000), null);
  assert.equal(incentivePoints(0), 0);
  assert.equal(incentivePoints(3), 60);
  assert.equal(incentivePoints(9), 100);
  assert.equal(incentivePoints(null), null);
  assert.equal(damPoints(null), null);
  assert.equal(damPoints(0), 40);
  assert.equal(damPoints(7), 80);
  assert.equal(agePoints(1), 100);
  assert.equal(agePoints(0), 70);
  assert.equal(agePoints(9), 45);
  assert.equal(ageAt(2024, 2026), 2);
  assert.equal(ageAt(null, 2026), null);
});

test("prospectScore: weighted mean of known factors; unknown ones rescaled out", () => {
  const all = prospectScore({ sireMedian: 40000, allMedian: 20000, sirePrograms: 5, damProduce: 3, age: 1, soldComparables: 14 });
  // 40*100 + 25*100 + 15*70 + 20*100 = 9550 / 100
  assert.equal(all.score, 96);
  assert.equal(all.confidence, "high");
  assert.equal(all.usedWeight, 100);
  const partial = prospectScore({ sireMedian: 20000, allMedian: 20000, sirePrograms: 0, damProduce: null, age: null, soldComparables: 2 });
  // (40*50 + 25*0) / 65 = 30.8
  assert.equal(partial.score, 31);
  assert.equal(partial.confidence, "low");
  assert.equal(partial.factors.find((f) => f.key === "dam").points, null);
  const none = prospectScore({ sireMedian: null, allMedian: null, sirePrograms: null, damProduce: null, age: 2, soldComparables: 0 });
  assert.equal(none.score, null, "too little known to score");
});

test("name rules: 20 characters counting spaces, letters numbers spaces only", () => {
  assert.equal(checkNameRules("Sample Dusty Drifter").ok, true);
  const long = checkNameRules("SIR REGINALD THUNDERBOLT");
  assert.equal(long.ok, false);
  assert.equal(long.length, 24);
  assert.match(long.problems[0], /limit is 20/);
  const bad = checkNameRules("Fame's Guy!");
  assert.equal(bad.ok, false);
  assert.match(bad.problems.join(" "), /"'", "!"/);
  assert.equal(checkNameRules("").ok, false);
  assert.equal(checkNameRules("12345").ok, false);
  assert.equal(normalizeName("  sample   iron   blaze "), "SAMPLE IRON BLAZE");
});

test("suggestNames: combos from sire and dam, rule-safe, unique, not the parents' names", () => {
  const s = suggestNames("BRISK LIL JET", "SIX OAK BABE");
  assert.ok(s.length >= 5 && s.length <= 8);
  assert.equal(s[0], "BRISK BABE");
  assert.ok(s.includes("JET SIX"));
  assert.ok(s.every((n) => checkNameRules(n).ok));
  assert.equal(new Set(s).size, s.length);
  assert.ok(!s.includes("BRISK LIL JET"));
  assert.deepEqual(suggestNames(null, null), []);
  assert.ok(suggestNames("SAMPLE IRON BLAZE", "").length >= 0);
  assert.ok(suggestNames("THE GOLDEN STREAKIN BUCKAROO", "SAMPLE IRON FALCON").every((n) => n.length <= 20));
});

test("auction: next minimum, standing, open, countdown", () => {
  assert.equal(nextMinimum({ opening_cents: 500000, increment_cents: 25000, current_cents: null, bid_count: 0 }), 500000);
  assert.equal(nextMinimum({ opening_cents: 500000, increment_cents: 25000, current_cents: 650000, bid_count: 4 }), 675000);
  assert.equal(nextMinimum({ opening_cents: 500000, increment_cents: 0, current_cents: 650000, bid_count: 4 }), 660000);
  assert.equal(standingOf({ you_lead: true, you_bid: true }), "winning");
  assert.equal(standingOf({ you_lead: false, you_bid: true }), "outbid");
  assert.equal(standingOf({ you_lead: false, you_bid: false }), "none");
  const now = Date.parse("2026-12-16T12:00:00Z");
  assert.equal(isOpen({ status: "open", ends_at: "2026-12-16T12:00:30Z" }, now), true);
  assert.equal(isOpen({ status: "open", ends_at: "2026-12-16T11:59:59Z" }, now), false);
  assert.equal(isOpen({ status: "sold", ends_at: "2026-12-17T00:00:00Z" }, now), false);
  assert.equal(countdown("2026-12-16T12:00:38Z", now), "38s");
  assert.equal(countdown("2026-12-16T12:04:09Z", now), "4m 09s");
  assert.equal(countdown("2026-12-16T15:12:00Z", now), "3h 12m");
  assert.equal(countdown("2026-12-18T16:00:00Z", now), "2d 4h");
  assert.equal(countdown("2026-12-16T11:00:00Z", now), "Ended");
  assert.equal(inSnipeWindow("2026-12-16T12:01:30Z", now), true);
  assert.equal(inSnipeWindow("2026-12-16T12:05:00Z", now), false);
  assert.equal(staggeredEnd("2026-12-16T12:00:00.000Z", 2), "2026-12-16T12:02:00.000Z");
});

test("auction: dollars to cents and bid checks", () => {
  assert.equal(dollarsToCents("12,500"), 1250000);
  assert.equal(dollarsToCents("$6750.50"), 675050);
  assert.equal(dollarsToCents("abc"), null);
  assert.equal(dollarsToCents("0"), null);
  assert.equal(bidProblem(null, null, 100), "Type a bid in dollars.");
  assert.match(bidProblem(500000, null, 675000), /lowest bid now is \$6,750/);
  assert.match(bidProblem(700000, 600000, 675000), /can't be lower/);
  assert.equal(bidProblem(700000, 900000, 675000), null);
});

test("auction phase: live, upcoming, closed, draft", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  assert.equal(phaseOf({ status: "live", starts_at: "2026-12-15T00:00:00Z", ends_at: "2026-12-18T00:00:00Z" }, now), "live");
  assert.equal(phaseOf({ status: "live", starts_at: "2026-12-20T00:00:00Z", ends_at: "2026-12-22T00:00:00Z" }, now), "upcoming");
  assert.equal(phaseOf({ status: "live", starts_at: "2026-12-01T00:00:00Z", ends_at: "2026-12-10T00:00:00Z" }, now), "closed");
  assert.equal(phaseOf({ status: "draft", starts_at: null, ends_at: null }, now), "draft");
  assert.equal(phaseOf({ status: "cancelled", starts_at: null, ends_at: null }, now), "closed");
});

test("time zone helpers: wall time in Chicago to UTC and back", async () => {
  const { zonedToIso, isoToZonedInput, tzOffsetMinutes } = await import("../../lib/sales/auction.ts");
  assert.equal(tzOffsetMinutes(Date.parse("2026-12-16T12:00:00Z"), "America/Chicago"), -360);
  assert.equal(tzOffsetMinutes(Date.parse("2026-07-01T12:00:00Z"), "America/Chicago"), -300);
  assert.equal(zonedToIso("2026-12-19T19:00", "America/Chicago"), "2026-12-20T01:00:00.000Z");
  assert.equal(zonedToIso("2026-07-04T08:30", "America/Denver"), "2026-07-04T14:30:00.000Z");
  assert.equal(zonedToIso("bad", "UTC"), null);
  assert.equal(isoToZonedInput(Date.parse("2026-12-20T01:00:00Z"), "America/Chicago"), "2026-12-19T19:00");
});
