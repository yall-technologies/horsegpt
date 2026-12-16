// Unit tests for the auction rules (lib/auction.ts). The database function auction_place_bid enforces the same rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bidErrorWords, checkBid, dollars, lotProblems, minNextBid, outcome, parseDollars, phase, quickBids, reserveMet, softClose, timeLeft } from "../../lib/auction.ts";

const NOW = new Date("2026-12-16T18:00:00Z");
const lot = (o = {}) => ({
  status: "active", sellerId: "seller", startsAt: "2026-12-15T18:00:00Z", endsAt: "2026-12-17T18:00:00Z", originalEndsAt: "2026-12-17T18:00:00Z",
  startingCents: 100000, incrementCents: 5000, reserveCents: 250000, highBidCents: null, highBidderId: null, bidCount: 0,
  softCloseMinutes: 2, extendMinutes: 2, ...o,
});

test("phase follows status and times", () => {
  assert.equal(phase(lot(), NOW), "open");
  assert.equal(phase(lot({ startsAt: "2026-12-17T00:00:00Z" }), NOW), "upcoming");
  assert.equal(phase(lot({ endsAt: "2026-12-16T18:00:00Z" }), NOW), "ended");
  assert.equal(phase(lot({ status: "cancelled" }), NOW), "cancelled");
  assert.equal(phase(lot({ status: "closed" }), NOW), "ended");
});

test("first bid must meet the starting bid; later bids the high bid plus the step", () => {
  assert.equal(minNextBid(lot()), 100000);
  assert.equal(minNextBid(lot({ highBidCents: 120000 })), 125000);
  assert.deepEqual(quickBids(lot({ highBidCents: 120000 })), [125000, 130000, 135000]);
  assert.equal(checkBid(lot(), "b1", 99999, NOW).code, "too_low");
  assert.equal(checkBid(lot(), "b1", 100000, NOW).ok, true);
  assert.equal(checkBid(lot({ highBidCents: 120000, highBidderId: "b2" }), "b1", 124999, NOW).code, "too_low");
});

test("bad bids are refused in the same order as the database", () => {
  assert.equal(checkBid(lot(), "b1", 0, NOW).code, "bad_amount");
  assert.equal(checkBid(lot(), "b1", 10.5, NOW).code, "bad_amount");
  assert.equal(checkBid(lot({ endsAt: "2026-12-16T17:59:59Z" }), "b1", 200000, NOW).code, "not_open");
  assert.equal(checkBid(lot(), "seller", 200000, NOW).code, "own_lot");
  assert.equal(checkBid(lot({ highBidCents: 120000, highBidderId: "b1" }), "b1", 200000, NOW).code, "already_high");
  assert.equal(checkBid(lot(), "b1", 1_000_000_001, NOW).code, "too_high");
});

test("soft close: a late bid pushes the end out, capped at the listed end + 24h", () => {
  const late = lot({ endsAt: "2026-12-16T18:01:00Z", originalEndsAt: "2026-12-16T18:01:00Z" });
  const r = checkBid(late, "b1", 100000, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.extended, true);
  assert.equal(r.endsAt, "2026-12-16T18:02:00.000Z");
  assert.equal(softClose(lot(), NOW).extended, false);
  const capped = softClose({ endsAt: "2026-12-16T18:00:30Z", originalEndsAt: "2026-12-15T18:00:00Z", softCloseMinutes: 2, extendMinutes: 10 }, NOW);
  assert.equal(capped.endsAt, "2026-12-16T18:00:30Z"); // already past the cap
  assert.equal(softClose({ endsAt: "2026-12-16T18:00:30Z", originalEndsAt: "2026-12-16T00:00:00Z", softCloseMinutes: 0, extendMinutes: 2 }, NOW).extended, false);
});

test("reserve and outcome", () => {
  assert.equal(reserveMet(lot({ highBidCents: 240000 })), false);
  assert.equal(reserveMet(lot({ highBidCents: 250000 })), true);
  assert.equal(reserveMet(lot({ reserveCents: null, highBidCents: 100000 })), true);
  const ended = { endsAt: "2026-12-16T17:00:00Z" };
  assert.deepEqual(outcome(lot({ ...ended, highBidCents: 260000, highBidderId: "b1" }), NOW), { state: "sold", winnerId: "b1" });
  assert.equal(outcome(lot({ ...ended, highBidCents: 200000, highBidderId: "b1" }), NOW).state, "no_sale");
  assert.equal(outcome(lot(ended), NOW).state, "no_bids");
  assert.equal(outcome(lot(), NOW).state, "open");
});

test("listing checks", () => {
  const ok = { title: "Sample gelding", startingCents: 100000, incrementCents: 5000, reserveCents: null, startsAt: "2026-12-16T18:00:00Z", endsAt: "2026-12-20T18:00:00Z" };
  assert.deepEqual(lotProblems(ok, NOW), []);
  assert.ok(lotProblems({ ...ok, reserveCents: 50000 }, NOW).includes("Reserve can't be below the starting bid."));
  assert.ok(lotProblems({ ...ok, endsAt: "2026-12-16T18:30:00Z" }, NOW).includes("Run bidding for at least an hour."));
  assert.ok(lotProblems({ ...ok, title: "x", incrementCents: 50 }, NOW).length >= 2);
});

test("money and time words", () => {
  assert.equal(dollars(125000), "$1,250");
  assert.equal(dollars(125050), "$1,250.50");
  assert.equal(parseDollars("$1,250.5"), 125050);
  assert.equal(parseDollars("12abc"), null);
  assert.equal(timeLeft("2026-12-19T22:00:00Z", NOW), "3d 4h");
  assert.equal(timeLeft("2026-12-16T18:04:09Z", NOW), "4m 09s");
  assert.equal(timeLeft("2026-12-16T17:00:00Z", NOW), "ended");
  assert.match(bidErrorWords("HG_AUCTION_TOO_LOW: 130000"), /\$1,300/);
});
