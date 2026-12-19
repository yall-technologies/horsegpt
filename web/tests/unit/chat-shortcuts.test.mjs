// Unit tests for the chat shortcut helpers (wording, links, loose matching). No network.  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bestMatch, drawSentence, entryHref, followHref, minutesPhrase, monthRange, nominationHref, ordinal, patternBookHref, patternHref, patternTarget,
  pickId, shiftHref, weekdayIndex,
} from "../../src/features/chat-ai/domain/chat-shortcuts-core.ts";

const NOW = new Date("2026-12-16T12:00:00Z");
const ID = "11111111-1111-4111-8111-111111111111";

test("ordinals", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 14, 21, 22, 62, 101, 111].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "14th", "21st", "22nd", "62nd", "101st", "111th"]);
});

test("minutes read in plain words", () => {
  assert.equal(minutesPhrase(0.2), "less than a minute");
  assert.equal(minutesPhrase(1), "about a minute");
  assert.equal(minutesPhrase(7), "about 7 minutes");
  assert.equal(minutesPhrase(41), "about 40 minutes");
  assert.equal(minutesPhrase(60), "about 1 hour");
  assert.equal(minutesPhrase(65), "about 1 hour 5 minutes");
  assert.equal(minutesPhrase(150), "about 2 hours 30 minutes");
});

test("draw sentence: position and time when a ride time is stored", () => {
  const rideAt = new Date(NOW.getTime() + 41 * 60000).toISOString();
  assert.equal(drawSentence({ position: 14, total: 62, rideAt, now: NOW }), "You go 14th of 62, about 40 minutes.");
  assert.equal(drawSentence({ position: 14, total: 62, rideAt, now: NOW, className: "Open 1D" }), "You go 14th of 62 in Open 1D, about 40 minutes.");
});

test("draw sentence: no times stored means position only, never a guess", () => {
  assert.equal(drawSentence({ position: 3, total: 9, rideAt: null, now: NOW }), "You go 3rd of 9.");
  assert.equal(drawSentence({ position: 3, total: 9, rideAt: "not a date", now: NOW }), "You go 3rd of 9.");
});

test("draw sentence: a ride time that already passed is not turned into minutes", () => {
  const past = new Date(NOW.getTime() - 5 * 60000).toISOString();
  assert.equal(drawSentence({ position: 2, total: 9, rideAt: past, now: NOW }), "You go 2nd of 9. The posted time for your run has passed.");
});

test("links open the filled-in screen", () => {
  assert.equal(entryHref({ slug: "spring-classic", classId: ID, animalId: ID }), `/events/spring-classic?class=${ID}&horse=${ID}#enter`);
  assert.equal(entryHref({ slug: "spring-classic" }), "/events/spring-classic#enter");
  assert.equal(followHref("spring-classic", " Jo Barrel "), "/events/spring-classic?follow=Jo%20Barrel#live");
  assert.equal(shiftHref("spring-classic", ID), `/events/spring-classic?shift=${ID}#volunteer`);
  assert.equal(nominationHref("bfa", ID), `/programs/bfa?horse=${ID}#nominate`);
  assert.equal(nominationHref("bfa"), "/programs/bfa#nominate");
  assert.equal(patternHref("poles"), "/rules/patterns?p=poles#pat-h");
  assert.equal(patternBookHref("nrha"), "/rules/patterns?o=nrha#official-h");
});

test("address-bar ids are checked against what the member can really use", () => {
  assert.equal(pickId(ID, [ID]), ID);
  assert.equal(pickId(ID.toUpperCase(), [ID]), ID);
  assert.equal(pickId(ID, ["22222222-2222-4222-8222-222222222222"]), null);
  assert.equal(pickId("not-an-id", [ID]), null);
  assert.equal(pickId(undefined, [ID]), null);
  assert.equal(pickId(["x"], [ID]), null);
});

test("class names match whole words only", () => {
  const classes = [{ n: "Open 1D" }, { n: "Open 4D" }, { n: "Youth 2D" }];
  assert.equal(bestMatch("open 4D", classes, (c) => c.n)?.n, "Open 4D");
  assert.equal(bestMatch("the open 1d", classes, (c) => c.n)?.n, "Open 1D");
  assert.equal(bestMatch("youth", classes, (c) => c.n)?.n, "Youth 2D");
  assert.equal(bestMatch("open", classes, (c) => c.n), null, "a tie asks instead of guessing");
  assert.equal(bestMatch("senior 3D", classes, (c) => c.n), null);
});

test("month ranges", () => {
  const today = new Date("2026-12-16T00:00:00Z");
  assert.deepEqual(monthRange(3, null, today), { from: "2027-03-01", to: "2027-03-31" });
  assert.deepEqual(monthRange(12, null, today), { from: "2026-12-01", to: "2026-12-31" });
  assert.deepEqual(monthRange(2, 2028, today), { from: "2028-02-01", to: "2028-02-29" });
});

test("weekday names", () => {
  assert.equal(weekdayIndex("Saturday"), 6);
  assert.equal(weekdayIndex("sat"), 6);
  assert.equal(weekdayIndex("Sun."), 0);
  assert.equal(weekdayIndex("later"), null);
  assert.equal(weekdayIndex(undefined), null);
});

const PATTERNS = [
  { key: "barrels", name: "Cloverleaf barrel pattern", event: "Barrel racing" }, { key: "poles", name: "Pole bending", event: "Pole bending" },
  { key: "keyhole", name: "Keyhole race", event: "Keyhole (gymkhana)" },
];
const BOOKS = [{ key: "nrha", short: "NRHA", name: "National Reining Horse Association", sports: "Reining" }, { key: "nbha", short: "NBHA", name: "National Barrel Horse Association", sports: "Barrel racing" }];

test("pattern requests find the drawn pattern or the association's book", () => {
  assert.deepEqual(patternTarget("NRHA pattern 1", PATTERNS, BOOKS), { kind: "book", key: "nrha", short: "NRHA", number: "1" });
  assert.deepEqual(patternTarget("show me nrha pattern 12", PATTERNS, BOOKS), { kind: "book", key: "nrha", short: "NRHA", number: "12" });
  assert.deepEqual(patternTarget("reining pattern 7", PATTERNS, BOOKS), { kind: "book", key: "nrha", short: "NRHA", number: "7" });
  assert.deepEqual(patternTarget("barrel pattern", PATTERNS, BOOKS), { kind: "pattern", key: "barrels", name: "Cloverleaf barrel pattern" });
  assert.deepEqual(patternTarget("pole bending", PATTERNS, BOOKS), { kind: "pattern", key: "poles", name: "Pole bending" });
  assert.equal(patternTarget("dressage test", PATTERNS, BOOKS), null);
});
