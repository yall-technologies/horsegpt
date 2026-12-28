// The breeding home's to-do lines and the season a booking starts on.
import assert from "node:assert/strict";
import { test } from "node:test";
import { homeNeeds } from "../../src/features/breeding-stallions/domain/home-needs.ts";
import { firstSeason } from "../../src/features/breeding-stallions/domain/season-choice.ts";

const TODAY = "2026-03-01";
const quiet = { waiting: 0, orders: [], toSign: [], deadlines: [], soonDays: 30, today: TODAY };
const order = (side, state, more = {}) => ({ side, state, container_back_on: null, container_due_on: null, ...more });
const keys = (facts) => homeNeeds({ ...quiet, ...facts }).map((n) => n.key);

test("nothing waiting says nothing", () => assert.deepEqual(keys({}), []));
test("one request reads as one, two as two", () => {
  assert.equal(homeNeeds({ ...quiet, waiting: 1 })[0].words, "1 breeding request waiting for your answer");
  assert.equal(homeNeeds({ ...quiet, waiting: 2 })[0].words, "2 breeding requests waiting for your answer");
});
test("an order is a to-do only for the side whose move it is", () => {
  assert.deepEqual(keys({ orders: [order("stallion", "asked")] }), ["orders"]);
  assert.deepEqual(keys({ orders: [order("mare", "asked")] }), []);
  assert.deepEqual(keys({ orders: [order("mare", "shipped")] }), ["orders"]);
  assert.deepEqual(keys({ orders: [order("stallion", "shipped")] }), []);
});
test("a container counts once it is late, and not after it is back", () => {
  assert.deepEqual(keys({ orders: [order("stallion", "arrived", { container_due_on: "2026-03-05" })] }), []);
  assert.deepEqual(keys({ orders: [order("stallion", "arrived", { container_due_on: "2026-02-20" })] }), ["orders"]);
  assert.deepEqual(keys({ orders: [order("stallion", "arrived", { container_due_on: "2026-02-20", container_back_on: "2026-02-19" })] }), []);
});
test("a contract to sign opens that contract", () => assert.equal(homeNeeds({ ...quiet, toSign: [{ breeding_id: "b1", mare_name: null }] })[0].href, "/breeding/b1/contract"));
test("deadlines group by stallion and leave out the far ones", () => {
  const due = (due_on) => ({ stallion_id: "s1", stallion: "Sample Oak Reign", due_on });
  const needs = homeNeeds({ ...quiet, deadlines: [due("2026-03-10"), due("2026-03-20"), due("2026-06-01")] });
  assert.equal(needs.length, 1);
  assert.equal(needs[0].words, "2 incentive deadlines in the next 30 days for Sample Oak Reign's foals");
});

const season = (year, open) => ({ year, open, words: "" });
test("a booking starts on the season asked for, or the first open one", () => {
  assert.equal(firstSeason([season(2026, true), season(2027, true)], 2027), 2027);
  assert.equal(firstSeason([season(2026, false), season(2027, true)], 2026), 2027);
  assert.equal(firstSeason([season(2026, false)], 2026), 2026);
  assert.equal(firstSeason([], 2026), 2026);
});
