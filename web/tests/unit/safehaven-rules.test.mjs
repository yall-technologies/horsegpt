// SafeHaven: where a horse's file and an agreement stand, and which programs fit what someone needs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { agreementState, statusFor } from "../../src/features/safehaven/domain/case-state.ts";
import { helpsWith, matching } from "../../src/features/safehaven/domain/help-match.ts";

test("a horse's file is placed when adopted, closed when it stays for good or passed on, and open otherwise", () => {
  assert.equal(statusFor("adopted"), "placed");
  assert.equal(statusFor("sanctuary"), "closed");
  assert.equal(statusFor("passed"), "closed");
  for (const s of ["intake", "vet_check", "rehab", "training", "ready", "pending"]) assert.equal(statusFor(s), "open");
});
test("an answered agreement keeps its answer even when the horse's file is gone; one never answered counts as taken back", () => {
  const a = { answer: null, taken_back_at: null, case_id: "c" };
  assert.equal(agreementState(a), "waiting");
  assert.equal(agreementState({ ...a, case_id: null }), "back");
  assert.equal(agreementState({ ...a, taken_back_at: "2026-12-27T00:00:00Z" }), "back");
  assert.equal(agreementState({ ...a, answer: "yes", case_id: null }), "yes");
  assert.equal(agreementState({ ...a, answer: "no" }), "no");
});
const everywhere = { name: "Everywhere", needs: ["vet"], states: [] }, texas = { name: "Texas hay", needs: ["hay", "vet"], states: ["TX"] }, small = { name: "A Texas vet", needs: ["vet"], states: ["TX"] };
test("a program counts only in its own states, and one with no states counts everywhere", () => {
  assert.equal(helpsWith(texas, ["hay", "vet"], "TX"), 2);
  assert.equal(helpsWith(texas, ["hay", "vet"], "OK"), 0);
  assert.equal(helpsWith(everywhere, ["vet"], "OK"), 1);
});
test("the program that covers most comes first, then local ones, then the alphabet", () => {
  assert.deepEqual(matching([everywhere, small, texas], ["hay", "vet"], "TX").map((p) => p.name), ["Texas hay", "A Texas vet", "Everywhere"]);
  assert.deepEqual(matching([texas, everywhere], ["hay"], "OK"), []);
});
