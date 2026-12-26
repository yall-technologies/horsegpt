// Unit tests for the stallion directory's address-bar reading and booking words.   node --test tests/unit/breeding-directory.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bookingNote, directoryHref, directoryYears, isFiltered, membersOnly, placesWords, readDirectoryQuery, requestState,
} from "../../src/features/breeding-stallions/domain/directory-query.ts";

const NOW = new Date("2026-06-01T12:00:00Z");
const read = (sp) => readDirectoryQuery(sp, NOW);

test("nothing asked gives the plain first page, sorted by name", () => {
  const f = read({});
  assert.deepEqual([f.q, f.year, f.maxFeeCents, f.open, f.sort, f.page], ["", null, null, false, "name", 1]);
  assert.equal(isFiltered(f), false);
  assert.equal(directoryHref(f), "/stallions");
});

test("fee is typed in dollars and kept as cents", () => {
  assert.equal(read({ fee: "$2,500" }).maxFeeCents, 250000);
  assert.equal(read({ fee: "1500.50" }).maxFeeCents, 150050);
});

test("a bad fee is ignored", () => {
  for (const fee of ["cheap", "-5", "0", "1e99", "  "]) assert.equal(read({ fee }).maxFeeCents, null);
});

test("unknown method, state, sort and year are dropped", () => {
  const f = read({ method: "toString", state: "ZZ", sort: "best", year: "1800" });
  assert.deepEqual([f.method, f.state, f.sort, f.year], ["", "", "name", null]);
});

test("next season can be picked and state is upper-cased", () => {
  assert.equal(directoryYears(NOW)[0], 2027);
  assert.deepEqual([read({ year: "2027" }).year, read({ state: "tx" }).state], [2027, "TX"]);
});

test("page stays between 1 and 200 and is whole", () => {
  assert.deepEqual(["-3", "abc", "2.7", "9999"].map((page) => read({ page }).page), [1, 1, 2, 200]);
});

test("a repeated value uses the first, and long text is cut", () => {
  const f = read({ q: ["  one  ", "two"], breed: "x".repeat(500) });
  assert.equal(f.q, "one");
  assert.equal(f.breed.length, 60);
});

test("member-only filters are told apart from name, program and year", () => {
  assert.equal(membersOnly(read({ q: "a", program: "b", year: "2026", sort: "fee_low" })), false);
  for (const sp of [{ breed: "Paint" }, { open: "1" }, { fee: "900" }, { method: Object.keys({ live_cover: 1 })[0] }, { state: "OK" }]) assert.equal(membersOnly(read(sp)), true);
});

test("the address keeps what was asked", () => {
  const f = read({ mare: "Dolly", q: "Ace", fee: "900", open: "on", sort: "newest" });
  assert.equal(directoryHref(f, 2), "/stallions?mare=Dolly&q=Ace&fee=900&open=1&sort=newest&page=2");
});

test("booking words", () => {
  assert.equal(bookingNote({ accepting: false, season_open: false, places_left: 3 }), "Not taking bookings");
  assert.equal(bookingNote({ accepting: true, season_open: false, places_left: 0 }), "Season full");
  assert.equal(bookingNote({ accepting: true, season_open: false, places_left: null }), "Not taking bookings");
  assert.equal(bookingNote({ accepting: true, season_open: true, places_left: null }), null);
  assert.deepEqual([placesWords(null), placesWords(0), placesWords(1), placesWords(4)], [null, null, "1 place left", "4 places left"]);
});

test("request button follows the posted seasons", () => {
  assert.equal(requestState(false, []), "closed");
  assert.equal(requestState(true, []), "open");
  assert.equal(requestState(true, [{ is_open: true, places_left: 0 }]), "full");
  assert.equal(requestState(true, [{ is_open: true, places_left: 0 }, { is_open: true, places_left: 2 }]), "open");
  assert.equal(requestState(true, [{ is_open: false, places_left: 2 }]), "closed");
});
