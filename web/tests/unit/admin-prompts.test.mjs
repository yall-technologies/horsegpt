// Admin edits what the AI is told: the edit box names every {{place}} the app fills in, each once.
// A save that drops or adds one is refused by the database: supabase/test/rls_admin_joined.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { placesIn } from "../../src/features/admin-support/domain/check-prompt.ts";
import { plainRefusal } from "../../src/features/admin-support/domain/plain-refusal.ts";

test("the places the app fills in are listed once each, in a steady order", () => {
  assert.deepEqual(placesIn("Today is {{today}}. {{shortcuts}} Again: {{today}}."), ["shortcuts", "today"]);
  assert.deepEqual(placesIn("Nothing to fill in, not {this} or {{ that }}."), []);
});

test("a refused instruction says which place to keep or take out", () => {
  assert.equal(plainRefusal("HG_BAD_VALUE: keep {{shortcuts}}"), "That doesn't fit: keep {{shortcuts}}.");
  assert.equal(plainRefusal("HG_BAD_VALUE: take out {{name}}"), "That doesn't fit: take out {{name}}.");
});
