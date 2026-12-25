// Every saved fact shows where it came from, and a question about limits gets the member's real number.
import { test } from "node:test";
import assert from "node:assert/strict";
import { factSource } from "../../src/features/chat-ai/domain/fact-source.ts";
import { planNote } from "../../src/features/chat-ai/domain/plan-note.ts";

const fact = { subject: "Test Horse", url: null, title: null, checked: "2026-12-16", app_path: null };

test("a fact read on the web shows that page", () => {
  assert.deepEqual(factSource({ ...fact, url: "https://a.com/x", title: "A page", app_path: "/horse/1" }), { label: "A page (saved 2026-12-16)", href: "https://a.com/x" });
  assert.equal(factSource({ ...fact, url: "https://a.com/x" }).label, "https://a.com/x (saved 2026-12-16)");
});

test("a fact from our own results shows our own page", () => {
  assert.deepEqual(factSource({ ...fact, app_path: "/horse/1" }), { label: "Test Horse, HorseGPT records", href: "/horse/1" });
});

test("a fact with no page, or an outside address posing as ours, has no source", () => {
  assert.equal(factSource(fact), null);
  assert.equal(factSource({ ...fact, app_path: "//evil.example" }), null);
  assert.equal(factSource({ ...fact, app_path: "javascript:1" }), null);
});

test("the plan line gives the real limit and what is left", () => {
  assert.match(planNote({ plan_name: "Test", daily_cap: 7, questions_left_today: 2 }), /Test: 7 questions a day, 2 left today/);
  assert.match(planNote({ plan_name: "Test", daily_cap: 7, questions_left_today: 0 }), /0 left today/);
  assert.equal(planNote(null), null);
  assert.equal(planNote({ plan_name: "Test", daily_cap: null, questions_left_today: null }), null);
});
