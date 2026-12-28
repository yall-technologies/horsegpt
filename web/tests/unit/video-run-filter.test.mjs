// The filters in a run list's address: odd values are left out, and the address can be built back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addressOf, arenaFromPath, hasFilters, NO_FILTERS, parseFilters, wantOf } from "../../src/features/video-ai/domain/run-filter.ts";

const HORSE = "11111111-1111-4111-8111-111111111111";

test("an empty address and empty form fields mean no filters", () => {
  assert.deepEqual(parseFilters({}), NO_FILTERS);
  const f = parseFilters({ q: "  ", horse: "", from: "", sort: "new", page: "" });
  assert.equal(hasFilters(f), false);
  assert.deepEqual(wantOf(f), {});
});

test("bad values are left out", () => {
  const f = parseFilters({ horse: "nope", from: "2026-02-30", to: "yesterday", pattern: "a b;drop", sort: "slow", page: "-3" });
  assert.deepEqual(f, NO_FILTERS);
  for (const page of ["0", "1.5", "abc", "Infinity"]) assert.equal(parseFilters({ page }).page, 1);
  assert.equal(parseFilters({ page: "999999" }).page, 500);
});

test("long text is cut and a repeated value takes the first", () => {
  assert.equal(parseFilters({ q: "x".repeat(500) }).q.length, 80);
  assert.equal(parseFilters({ tag: ["first", "second"] }).tag, "first");
});

test("good values become what the database is asked for", () => {
  const f = parseFilters({ q: "sample", horse: HORSE, arena: "sample arena", pattern: "barrels", from: "2026-01-02", sort: "fast" });
  assert.deepEqual(wantOf(f), { words: "sample", animal: HORSE, arena: "sample arena", pattern: "barrels", from: "2026-01-02", sort: "fast" });
});

test("an address reads back to the same filters", () => {
  const f = parseFilters({ q: "a & b", arena: "sample arena", sort: "fast", page: "3" });
  const url = new URL(addressOf("/video/library", f), "http://example.test");
  assert.deepEqual(parseFilters(Object.fromEntries(url.searchParams)), f);
  assert.equal(addressOf("/video/library", NO_FILTERS), "/video/library");
  assert.equal(addressOf("/video/everyone", NO_FILTERS, { tab: "following" }), "/video/everyone?tab=following");
});

test("the arena in the path is decoded without failing on a broken code", () => {
  assert.equal(arenaFromPath("sample%20arena"), "sample arena");
  assert.equal(arenaFromPath("sample%2"), "sample%2");
});
