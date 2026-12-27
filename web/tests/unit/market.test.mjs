// Unit tests for the marketplace rules (filters in the address, prices, ages, ad checks, "Write my ad").
//   node --test tests/unit/market.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeFilterCount, ageLabel, ageOf, alertFilters, checkAd, cleanAd, describeFilters, detailPairs, draftAd, EMPTY_FILTERS, factsLine, filtersFromAlert,
  filtersToQuery, isFeatured, marketHref, newSince, nextStatuses, parseFilters, priceLabel, priceModesFor, priceToCents, ratingLabel, readDetails,
  findArgs, pointFromAlert, sinceWords, tabOf,
} from "../../lib/market/core.ts";

const NOW = new Date("2026-12-16T12:00:00Z");

test("parseFilters reads the address safely and swaps reversed ranges", () => {
  const f = parseFilters({ kind: "horse_sale", q: "  lucy ", sex: "mare", state: "tx", min: "$25,000", max: "5000", min_age: "12", max_age: "4", sort: "price_low", page: "3" });
  assert.equal(f.kind, "horse_sale");
  assert.equal(f.q, "lucy");
  assert.equal(f.state, "TX");
  assert.deepEqual([f.minPrice, f.maxPrice], [5000, 25000]);
  assert.deepEqual([f.minAge, f.maxAge], [4, 12]);
  assert.equal(f.sort, "price_low");
  assert.equal(f.page, 3);
  const bad = parseFilters({ kind: "cars", sex: "unicorn", state: "Texas", sort: "random", page: "-2", min: "abc" });
  assert.deepEqual({ ...bad }, { ...EMPTY_FILTERS });
});

test("filters go back into a short address and survive a round trip", () => {
  const f = parseFilters({ kind: "trailer", max: "80000", sort: "new" });
  assert.equal(filtersToQuery(f), "kind=trailer&max=80000&sort=new");
  assert.deepEqual(parseFilters(Object.fromEntries(new URLSearchParams(filtersToQuery(f)))), f);
  assert.equal(marketHref(EMPTY_FILTERS), "/market");
  assert.equal(marketHref({ ...f, page: 4 }), "/market?kind=trailer&max=80000&sort=new", "changing filters goes back to page 1");
  assert.equal(marketHref(f, { page: 2 }), "/market?kind=trailer&max=80000&sort=new&page=2");
  assert.equal(activeFilterCount(f), 1);
});

test("findArgs keeps whole dollars, turns pages into offsets and only sends what is set", () => {
  const a = findArgs(parseFilters({ min: "1000", max: "2500", page: "2", breed: "Paint" }), 24).p;
  assert.deepEqual(a, { breed: "Paint", minPrice: 1000, maxPrice: 2500, sort: "featured", limit: 24, offset: 24 });
});

test("findArgs: distance needs a point, nearest without one falls back to newest", () => {
  const f = parseFilters({ near: "76086", miles: "50", sort: "near" });
  const without = findArgs(f).p;
  assert.equal(without.sort, "new");
  assert.equal("miles" in without || "lat" in without, false);
  const with_ = findArgs(f, 24, { lat: 32.7, lng: -97.8 }).p;
  assert.deepEqual([with_.sort, with_.miles, with_.lat, with_.lng], ["near", 50, 32.7, -97.8]);
});

test("the newer filters are read, sent and described", () => {
  const f = parseFilters({ color: "sorrel", sire: "Dash", cond: "Good", min_h: "16", max_h: "14", video: "1", records: "1", dropped: "1", following: "1", sold: "1", kind: "feed", group: "not-an-id" });
  assert.deepEqual([f.minHeight, f.maxHeight], [14, 16]);
  assert.equal(f.group, "");
  const p = findArgs(f).p;
  assert.deepEqual([p.kind, p.color, p.sire, p.condition, p.video, p.records, p.dropped, p.following, p.sold], ["feed", "sorrel", "Dash", "Good", "true", "true", "true", "true", "true"]);
  assert.equal(activeFilterCount(f), 9);
  assert.match(describeFilters(f), /Hay and feed · Sold · sorrel · Sire or dam Dash · Good/);
  assert.deepEqual(parseFilters(Object.fromEntries(new URLSearchParams(filtersToQuery(f)))), f);
});

test("a saved distance search keeps its point and reads back", () => {
  const f = parseFilters({ near: "Weatherford, TX", miles: "250", video: "1", cond: "Fair" });
  const saved = JSON.parse(JSON.stringify(alertFilters(f, { lat: 32.76, lng: -97.79 })));
  assert.deepEqual(pointFromAlert(saved), { lat: 32.76, lng: -97.79 });
  const back = filtersFromAlert(saved);
  assert.deepEqual([back.near, back.miles, back.video, back.condition], ["Weatherford, TX", 250, true, "Fair"]);
  assert.equal(pointFromAlert(alertFilters(f)), null);
  assert.equal(pointFromAlert(null), null);
});

test("saved searches keep filters, not the page, and read back the same", () => {
  const f = parseFilters({ kind: "horse_sale", sex: "mare", discipline: "Barrel racing", state: "TX", max: "25000", page: "5", sort: "price_high" });
  const saved = JSON.parse(JSON.stringify(alertFilters(f)));
  assert.equal("page" in saved, false);
  const back = filtersFromAlert(saved);
  assert.equal(back.kind, "horse_sale");
  assert.equal(back.maxPrice, 25000);
  assert.equal(back.page, 1);
  assert.equal(describeFilters(f), "Horse for sale · Mare · Barrel racing · TX · up to $25,000");
  assert.equal(describeFilters(EMPTY_FILTERS), "All ads");
});

test("prices read the way sellers mean them", () => {
  assert.equal(priceLabel(4500000, "obo"), "$45,000 or best offer");
  assert.equal(priceLabel(null, "call"), "Call for price");
  assert.equal(priceLabel(4500000, "call"), "Call for price");
  assert.equal(priceLabel(0, "free"), "Free");
  assert.equal(priceLabel(65000, "fixed", "horse_lease"), "$650 a month");
  assert.equal(priceLabel(50000, "adoption_fee", "rehome"), "$500 adoption fee");
  assert.equal(priceLabel(1999, "fixed"), "$19.99");
  assert.equal(priceToCents("$12,500"), 1250000);
  assert.equal(priceToCents("12.5"), 1250);
  assert.equal(priceToCents("twelve"), null);
  assert.deepEqual(priceModesFor("rehome"), ["adoption_fee", "free"], "rehoming never auctions");
  assert.ok(!priceModesFor("rehome").includes("auction"));
});

test("ages and card facts", () => {
  assert.equal(ageOf(2017, NOW), 9);
  assert.equal(ageLabel(2026, NOW), "Foal");
  assert.equal(ageLabel(2025, NOW), "Yearling");
  assert.equal(ageLabel(null, NOW), null);
  assert.equal(factsLine({ kind: "horse_sale", foal_year: 2017, sex: "MARE", breed: "Quarter Horse" }, NOW), "9 years · Mare · Quarter Horse");
  assert.equal(factsLine({ kind: "trailer", foal_year: 2019 }, NOW), "", "no horse facts on a trailer");
});

test("checkAd explains problems in plain words; publishing needs a photo for horses", () => {
  const base = { kind: "horse_sale", title: "Fast Lane Lucy", description: "", price: "45000", price_mode: "obo", breed: "", sex: "", color: "", foal_year: "2017",
    height: "15.1", disciplines: [], sire: "", dam: "", city: "", state: "TX", video_url: "", photoCount: 1 };
  assert.deepEqual(checkAd(base, true, NOW), {});
  const e = checkAd({ ...base, title: "x", price: "", foal_year: "1800", height: "40", video_url: "http://x", photoCount: 0, state: "" }, true, NOW);
  assert.match(e.title, /at least 3/);
  assert.match(e.price, /Call for price/);
  assert.match(e.foal_year, /between 1980/);
  assert.match(e.height, /hands/);
  assert.match(e.video_url, /https/);
  assert.match(e.photos, /at least one photo/);
  assert.match(e.state, /state/);
  assert.equal(checkAd({ ...base, photoCount: 0, state: "" }, false, NOW).photos, undefined, "drafts can be saved without photos");
  assert.equal(checkAd({ ...base, kind: "tack", photoCount: 0 }, true, NOW).photos, undefined, "tack can go live without a photo");
  assert.equal(checkAd({ ...base, price_mode: "call", price: "" }, true, NOW).price, undefined);
  assert.ok(checkAd({ ...base, kind: "rehome", price_mode: "auction" }, true, NOW).price_mode);
});

test("details per kind are read, cleaned and shown in order", () => {
  const form = { d_make: "Featherlite", d_year: "2019", d_horse_count: "3", d_living_quarters: "yes", d_hitch: "Gooseneck", d_junk: "x" };
  const d = readDetails("trailer", (k) => form[k] ?? "");
  assert.deepEqual(d, { make: "Featherlite", year: 2019, horse_count: 3, living_quarters: true, hitch: "Gooseneck" });
  assert.deepEqual(readDetails("trailer", (k) => (k === "d_hitch" ? "Fifth wheel" : "")), {}, "only listed choices are kept");
  assert.deepEqual(detailPairs("property", { acres: 40, stalls: 12 }), [["Acres", "40 acres"], ["Stalls", "12"]]);
  assert.deepEqual(detailPairs("trailer", { living_quarters: false }), [["Living quarters", "No"]]);
});

test("Write my ad: cleaned model text and a plain fallback draft from facts only", () => {
  assert.equal(cleanAd("**Lucy** is fast [1].\n\n\n\n- Hauls well"), "Lucy is fast.\n\nHauls well");
  const t = draftAd({ kind: "horse_sale", title: "Fast Lane Lucy", breed: "Quarter Horse", sex: "mare", color: "Bay", foal_year: 2017, height: "15.1",
    sire: "SAMPLE AMBER ECHO", dam: "SAMPLE GOLDEN FALCON", disciplines: ["Barrel racing"], city: "Stephenville", state: "TX" }, NOW);
  assert.match(t, /^Fast Lane Lucy is a Bay Quarter Horse mare, 9 years old, standing 15.1 hands\./);
  assert.match(t, /By SAMPLE AMBER ECHO out of SAMPLE GOLDEN FALCON\./);
  assert.match(t, /Located in Stephenville, TX\./);
  assert.doesNotMatch(t, /\$|winner|sound/i, "never invents price, earnings or soundness");
  const tack = draftAd({ kind: "tack", title: "Martin barrel saddle", details: { category: "Saddle", condition: "Like new" } }, NOW);
  assert.match(tack, /Category: Saddle\. Condition: Like new\./);
});

test("seller side: status moves, new matches, ratings", () => {
  assert.deepEqual(nextStatuses("active"), ["pending", "sold", "withdrawn"]);
  assert.deepEqual(nextStatuses("draft"), ["active"]);
  const rows = [{ created_at: "2026-12-10T00:00:00Z" }, { created_at: "2026-12-15T00:00:00Z" }];
  assert.equal(newSince(rows, "2026-12-12T00:00:00Z").length, 1);
  assert.equal(newSince(rows, null).length, 2);
  assert.equal(ratingLabel(4.666, 3), "4.7 out of 5 · 3 reviews");
  assert.equal(ratingLabel(null, 0), "No reviews yet");
  assert.equal(isFeatured("2026-12-20T00:00:00Z", NOW), true);
  assert.equal(isFeatured(null, NOW), false);
  assert.equal(tabOf("horse_share"), "lease");
  assert.equal(tabOf("equipment"), "tack");
  assert.equal(sinceWords("2026-12-13T12:00:00Z", NOW), "3 days ago");
  assert.equal(sinceWords("2026-10-01T12:00:00Z", NOW), "on Oct 1, 2026");
});

import { draftInquiry } from "../../lib/market/core.ts";
test("draftInquiry: horse ad asks about vet, hauling, record and a trial ride", () => {
  const t = draftInquiry({ title: "Dobe", horse: true, disciplines: ["Barrel racing"] });
  for (const w of ["still available", "vet check", "soundness", "haul, clip and load", "barrel racing", "trial ride"]) assert.ok(t.includes(w), w);
});
test("draftInquiry: tack ad has no trial ride", () => {
  const t = draftInquiry({ title: "Roping saddle", horse: false });
  assert.ok(t.includes("still available") && !t.includes("trial ride"));
});
