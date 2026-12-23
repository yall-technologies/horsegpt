// Canonical slug normalization, 301 resolution, and /@handle rewrite unit tests.
//   node --test tests/unit/canonical-slugs.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HTTP_PERMANENT_REDIRECT,
  MAX_SLUG_LENGTH,
  canonicalPathFor,
  decideCanonicalRedirect,
  isUuid,
  isValidSlug,
  namespaceForEntityType,
  normalizeSlug,
  rewriteAtHandlePath,
} from "../../src/core/graph/canonical-slugs.ts";

test("normalizeSlug cleans spaces, %20 encodings, accents, and punctuation", () => {
  assert.equal(normalizeSlug("Metallic%20Cat"), "metallic-cat");
  assert.equal(normalizeSlug("  6666 Ranch & Co.! "), "6666-ranch-co");
  assert.equal(normalizeSlug("Café del Río"), "cafe-del-rio");
  assert.equal(normalizeSlug("---Double---Dash---"), "double-dash");
  assert.equal(normalizeSlug("a".repeat(120)).length, MAX_SLUG_LENGTH);
});

test("isValidSlug accepts clean slugs and blocks reserved words", () => {
  assert.equal(isValidSlug("metallic-cat"), true);
  assert.equal(isValidSlug("6666-ranch"), true);
  for (const reserved of ["admin", "api", "studio", "login", "wallet", "pay", "id", "h", "p", "e"]) {
    assert.equal(isValidSlug(reserved), false, reserved);
  }
  assert.equal(isValidSlug(""), false);
  assert.equal(isValidSlug("Bad_Slug"), false);
});

test("isUuid validates standard UUIDs", () => {
  assert.equal(isUuid("11111111-2222-4333-8444-555555555555"), true);
  assert.equal(isUuid("not-a-uuid"), false);
});

test("canonicalPathFor and namespaceForEntityType map all 4 canonical namespaces", () => {
  assert.equal(canonicalPathFor("person", "Kinnon"), "/@kinnon");
  assert.equal(canonicalPathFor("horse", "Metallic%20Cat"), "/h/metallic-cat");
  assert.equal(canonicalPathFor("page", "6666 Ranch"), "/p/6666-ranch");
  assert.equal(canonicalPathFor("event", "NFR 2026"), "/e/nfr-2026");

  assert.equal(namespaceForEntityType("person"), "person");
  assert.equal(namespaceForEntityType("animal"), "horse");
  assert.equal(namespaceForEntityType("event_show"), "event");
  assert.equal(namespaceForEntityType("organization"), "page");
});

test("decideCanonicalRedirect renders canonical slugs and 301s retired, merged, or unnormalized slugs", () => {
  const uuidA = "11111111-2222-4333-8444-555555555555";
  const uuidB = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

  const exact = decideCanonicalRedirect("horse", "metallic-cat", {
    thing_uuid: uuidA,
    canonical_slug: "metallic-cat",
    redirect_needed: false,
    merged_into: null,
  });
  assert.deepEqual(exact, { action: "render", thingUuid: uuidA, canonicalSlug: "metallic-cat" });

  const renamed = decideCanonicalRedirect("page", "old-ranch-name", {
    thing_uuid: uuidA,
    canonical_slug: "sixes-ranch",
    redirect_needed: true,
    merged_into: null,
  });
  assert.equal(renamed.action, "redirect");
  if (renamed.action === "redirect") {
    assert.equal(renamed.status, HTTP_PERMANENT_REDIRECT);
    assert.equal(renamed.location, "/p/sixes-ranch");
  }

  const merged = decideCanonicalRedirect("horse", "dup-cat", {
    thing_uuid: uuidB,
    canonical_slug: "metallic-cat",
    redirect_needed: true,
    merged_into: uuidB,
  });
  assert.equal(merged.action, "redirect");
  if (merged.action === "redirect") {
    assert.equal(merged.status, HTTP_PERMANENT_REDIRECT);
    assert.equal(merged.location, "/h/metallic-cat");
    assert.equal(merged.mergedInto, uuidB);
  }

  const unnormalized = decideCanonicalRedirect("horse", "Metallic%20Cat", null);
  assert.equal(unnormalized.action, "redirect");
  if (unnormalized.action === "redirect") {
    assert.equal(unnormalized.status, HTTP_PERMANENT_REDIRECT);
    assert.equal(unnormalized.location, "/h/metallic-cat");
  }

  assert.deepEqual(decideCanonicalRedirect("page", "admin", null), { action: "not_found" });
  assert.deepEqual(decideCanonicalRedirect("horse", "missing-horse", null), { action: "not_found" });
});

test("rewriteAtHandlePath maps /@<handle> to /u/<handle> and ignores other paths", () => {
  assert.equal(rewriteAtHandlePath("/@kinnon"), "/u/kinnon");
  assert.equal(rewriteAtHandlePath("/@kinnon/posts"), "/u/kinnon/posts");
  assert.equal(rewriteAtHandlePath("/h/metallic-cat"), null);
  assert.equal(rewriteAtHandlePath("/@"), null);
  assert.equal(rewriteAtHandlePath("/@../etc"), null);
});
