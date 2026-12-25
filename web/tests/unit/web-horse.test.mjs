// A horse read on the web becomes a record only when we hold no horse by that whole name.
import { test } from "node:test";
import assert from "node:assert/strict";
import { holdsName, webHorseNames } from "../../src/features/chat-ai/domain/web-horse.ts";
import { siteName } from "../../src/core/records/site-name.ts";

const fact = (subject, field, subject_kind = "horse") => ({ subject, field, subject_kind });

test("only horses with a hard fact are asked about, each once", () => {
  assert.deepEqual(webHorseNames([fact("Test Dash", "sire"), fact("TEST DASH", "foaled"), fact("Test Bay", "color"), fact("Test Rider", "sire", "person")]), ["Test Dash"]);
  assert.deepEqual(webHorseNames([]), []);
});

test("we hold a horse only when the whole name matches, whatever the case or marks", () => {
  assert.equal(holdsName("Test's Dash", [{ name: "TESTS DASH" }]), true);
  assert.equal(holdsName("Test Dash", [{ name: "Test Dash Junior" }, { name: "Test" }]), false);
  assert.equal(holdsName("Test Dash", []), false);
});

test("a name in another alphabet is not taken for an empty one", () => {
  assert.equal(holdsName("\u0422\u0435\u0441\u0442", [{ name: "Test" }]), false);
  assert.deepEqual(webHorseNames([fact("!!!", "sire")]), []);
});

test("the site name is the address without www, and a bad address says the web", () => {
  assert.equal(siteName("https://www.example.test/horse/1"), "example.test");
  assert.equal(siteName("nope"), "the web");
});
