// Directory and Services: reading the Find a pro address bar, its limits, and writing it back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({ resolve(spec, ctx, next) {
  const alias = /^@(core)?\/(.*)$/.exec(spec);
  return next(alias ? new URL(`../../${alias[1] ? "src/core/" : ""}${alias[2]}.ts`, import.meta.url).href : spec, ctx);
} });
const { isNear, onlyOwnPages, readSearch, searchArgs, searchQuery } = await import("../../src/features/directory-services/domain/search.ts");
const back = (s) => readSearch(Object.fromEntries(new URLSearchParams(searchQuery(s))));

test("an empty address bar asks for nothing", () => {
  const s = readSearch({});
  assert.equal(searchQuery(s), "");
  assert.equal(s.proKind, null);
  assert.equal(onlyOwnPages(s), false);
  assert.equal(isNear(s), false);
});

test("made-up values are dropped instead of passed on", () => {
  const s = readSearch({ kind: "wizard", discipline: "Jousting", state: "ZZ", tag: "a b", category: "DROP;TABLE", miles: "51", stars: "5", sort: "price", accepting: "yes", comes: "0", open: "true", verified: "on", lat: "north", lng: "-105" });
  assert.equal(searchQuery(s), "");
  assert.equal(isNear(s), false);
});

test("a built-in object name is not a kind of business", () => {
  for (const kind of ["constructor", "toString", "__proto__"]) {
    const s = readSearch({ kind });
    assert.equal(s.type, "", kind);
    assert.equal(s.proKind, null, kind);
  }
});

test("older kind links still find the same pros", () => {
  assert.deepEqual([readSearch({ kind: "chiropractor" }).type, readSearch({ kind: "chiropractor" }).proKind], ["bodywork", "therapist"]);
  assert.deepEqual([readSearch({ kind: "breeding_station" }).type, readSearch({ kind: "breeding_station" }).proKind], ["breeder", "breeding_station"]);
  assert.equal(readSearch({ kind: "other" }).proKind, null); // "other" is a listing type of its own
});

test("typed words and tags stop at their length limits", () => {
  for (const [typed, kept] of [[79, 79], [80, 80], [81, 80]]) {
    const s = readSearch({ q: "a".repeat(typed), city: "b".repeat(typed) });
    assert.equal(s.q.length, kept);
    assert.equal(s.city.length, kept);
  }
  assert.equal(readSearch({ tag: "a".repeat(60) }).tag.length, 60);
  assert.equal(readSearch({ tag: "a".repeat(61) }).tag, "");
  assert.equal(readSearch({ category: "a".repeat(61) }).category, "");
});

test("where I am needs both numbers, each on the map", () => {
  assert.equal(isNear(readSearch({ lat: "0", lng: "0" })), true);
  assert.equal(isNear(readSearch({ lat: "90", lng: "-180" })), true);
  for (const sp of [{ lat: "90.01", lng: "0" }, { lat: "0", lng: "180.01" }, { lat: "40" }, { lng: "-105" }, { lat: "", lng: "" }, { lat: "Infinity", lng: "0" }]) {
    const s = readSearch(sp);
    assert.deepEqual([s.lat, s.lng], [null, null], JSON.stringify(sp));
  }
});

test("a full search survives a trip through the address, without where I am standing", () => {
  const s = readSearch({ q: "  Pat Sample & Co = #1? ", kind: "farrier", discipline: "Barrel racing", state: "co", city: "Sample Springs", tag: "easy_keeper", category: "hoof_care", miles: "25", stars: "4.5", sort: "rating", accepting: "1", comes: "1", open: "1", verified: "1", lat: "39.7", lng: "-105" });
  assert.equal(s.q, "Pat Sample & Co = #1?");
  assert.equal(s.state, "CO");
  assert.equal(/(^|&)(lat|lng)=/.test(searchQuery(s)), false);
  assert.deepEqual(back(s), { ...s, lat: null, lng: null });
});

test("a repeated value uses the first one", () => {
  assert.equal(readSearch({ q: ["farrier", "vet"], state: ["tx", "co"] }).q, "farrier");
  assert.equal(readSearch({ state: ["tx", "co"] }).state, "TX");
});

test("filters only a business page can answer leave the public listings out", () => {
  for (const sp of [{ tag: "x" }, { category: "x" }, { stars: "3" }, { accepting: "1" }, { comes: "1" }, { verified: "1" }]) assert.equal(onlyOwnPages(readSearch(sp)), true, JSON.stringify(sp));
  for (const sp of [{ q: "vet" }, { state: "CO" }, { kind: "vet" }, { sort: "rating" }, { city: "Sampleton" }]) assert.equal(onlyOwnPages(readSearch(sp)), false, JSON.stringify(sp));
});

test("Open now is a filter the public listings can't answer either", () => {
  // The form says so under the box: "These filters only find businesses that run their own page here."
  assert.equal(onlyOwnPages(readSearch({ open: "1" })), true);
});

test("the database gets empty choices as nothing, and the page kind rather than the listing type", () => {
  const args = searchArgs(readSearch({ kind: "bodywork" }), 20);
  assert.deepEqual([args.kind, args.miles, args.stars, args.lat, args.limit], ["therapist", null, null, null, 20]);
});
