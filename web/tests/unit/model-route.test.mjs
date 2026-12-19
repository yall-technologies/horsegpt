// Unit tests for chat smart routing (lib/model-route.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { pickRoute } from "../../src/core/ai/model-route.ts";
const DEEP_OVER = 280; // the seeded value of setting chat_deep_over_chars

test("small talk goes to the fast model", () => {
  for (const q of ["hi", "Thanks!", "ok", "good morning"]) assert.equal(pickRoute(q, "fast", DEEP_OVER), "fast");
});
test("facts, results and news go to the tool model", () => {
  for (const q of ["who won the nfr", "Show me the pedigree of SAMPLE BRISK ARROW", "What is the latest EHV-1 outbreak news?", "Who leads the WPRA barrel racing world standings?"])
    assert.equal(pickRoute(q, "fast", DEEP_OVER), "tools");
});
test("research, comparisons and plans go to the deep model", () => {
  for (const q of ["Which barrel racing stallions cross well on a Sample Rusty Drifter mare?", "Plan my trip to the NBHA World Show in Perry, Georgia", "Compare Sample Iron Blaze and Firewater Canyon foals", "Teach me how to run a better first barrel, step by step lesson"])
    assert.equal(pickRoute(q, "fast", DEEP_OVER), "deep");
});
test("the Deep pick always uses the deep model", () => {
  assert.equal(pickRoute("hi", "deep", DEEP_OVER), "deep");
});
