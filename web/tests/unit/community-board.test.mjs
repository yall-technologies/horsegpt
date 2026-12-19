// Unit tests for the community helpers (money, progress, dates, lists, heights, Stripe test-mode check).
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  daysLeft, endsLabel, isState, isStripeTestKey, lookingLabel, money, parseDollars, parseHands, percent, place, splitList,
} from "../../src/features/social-feed/domain/community.ts";

test("money and typed dollars", () => {
  assert.equal(money(125000), "$1,250");
  assert.equal(money(2550), "$25.50");
  assert.equal(parseDollars("$1,250"), 125000);
  assert.equal(parseDollars("25.5"), 2550);
  assert.equal(parseDollars(" 10 "), 1000);
  assert.equal(parseDollars("0"), null);
  assert.equal(parseDollars("-5"), null);
  assert.equal(parseDollars("ten"), null);
  assert.equal(parseDollars("1.234"), null);
});

test("progress percent", () => {
  assert.equal(percent(0, 1000), 0);
  assert.equal(percent(250, 1000), 25);
  assert.equal(percent(999, 1000), 99);
  assert.equal(percent(5000, 1000), 100);
  assert.equal(percent(10, 0), 0);
});

test("days left counts today and stops at zero", () => {
  assert.equal(daysLeft(null, "2026-12-16"), null);
  assert.equal(daysLeft("2026-12-16", "2026-12-16"), 1);
  assert.equal(daysLeft("2026-12-20", "2026-12-16"), 5);
  assert.equal(daysLeft("2026-12-01", "2026-12-16"), 0);
  assert.equal(endsLabel("2026-12-16", "2026-12-16"), "Last day");
  assert.equal(endsLabel("2026-12-01", "2026-12-16"), "Ended");
  assert.equal(endsLabel("2026-12-20", "2026-12-16"), "5 days left");
});

test("Stripe runs only with a test-mode secret key", () => {
  assert.equal(isStripeTestKey("sk_test_abc"), true);
  assert.equal(isStripeTestKey("sk_live_abc"), false);
  assert.equal(isStripeTestKey("rk_test_abc"), false);
  assert.equal(isStripeTestKey(undefined), false);
  assert.equal(isStripeTestKey(""), false);
});

test("lists, places, states, labels", () => {
  assert.deepEqual(splitList("Trail, ranch riding; trail\nDressage"), ["Trail", "ranch riding", "Dressage"]);
  assert.equal(splitList("a,b,c,d,e,f,g,h").length, 6);
  assert.equal(place("Weatherford", "TX"), "Weatherford, TX");
  assert.equal(place(null, "TX"), "TX");
  assert.equal(place("", ""), null);
  assert.equal(isState("TX"), true);
  assert.equal(isState("XX"), false);
  assert.equal(lookingLabel("hauling_partner"), "Hauling partner");
});

test("heights in hands", () => {
  assert.equal(parseHands("15.2"), 15.2);
  assert.equal(parseHands("16 hh"), 16);
  assert.equal(parseHands("15.5"), null);
  assert.equal(parseHands("4"), null);
  assert.equal(parseHands(""), null);
});
