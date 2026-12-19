// Unit tests for chat smart routing (lib/model-route.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { pickRoute } from "../../src/core/ai/model-route.ts";

test("small talk goes to the fast model", () => {
  for (const q of ["hi", "Thanks!", "ok", "good morning"]) assert.equal(pickRoute(q), "fast");
});
test("facts, results and news go to the tool model", () => {
  for (const q of ["who won the nfr", "Show me the pedigree of ACRES OF DOCSANNA", "What is the latest EHV-1 outbreak news?", "Who leads the WPRA barrel racing world standings?"])
    assert.equal(pickRoute(q), "tools");
});
test("research, comparisons and plans go to the deep model", () => {
  for (const q of ["Which barrel racing stallions cross well on a Frenchmans Guy mare?", "Plan my trip to the NBHA World Show in Perry, Georgia", "Compare Dash Ta Fame and Firewater Canyon foals", "Teach me how to run a better first barrel, step by step lesson"])
    assert.equal(pickRoute(q), "deep");
});
test("the Deep pick always uses the deep model", () => {
  assert.equal(pickRoute("hi", "deep"), "deep");
});
