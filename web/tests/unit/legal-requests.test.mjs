// Unit tests for the public legal request checks and the sign-up age groups.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkRequest, isAgeGroup, mailtoFallback } from "../../src/features/trust-safety/domain/legal-requests.ts";
import data from "../../src/features/trust-safety/config/legal-pages.json" with { type: "json" };

const who = { name: "Pat Rider", email: "Pat@Example.test" };

test("privacy request needs a type and lower-cases the email", () => {
  assert.equal(checkRequest("privacy", who).ok, false);
  const r = checkRequest("privacy", { ...who, type: "do_not_sell" });
  assert.equal(r.ok, true);
  assert.equal(r.email, "pat@example.test");
  assert.equal(r.payload.type, "do_not_sell");
});

test("fix and child requests need details", () => {
  assert.equal(checkRequest("privacy", { ...who, type: "fix" }).field, "details");
  assert.equal(checkRequest("privacy", { ...who, type: "child", details: "My son, Ft Worth results" }).ok, true);
});

test("bad email and bad links are refused", () => {
  assert.equal(checkRequest("privacy", { ...who, email: "nope", type: "access" }).field, "email");
  assert.equal(checkRequest("privacy", { ...who, type: "access", page: "javascript:alert(1)" }).field, "page");
  assert.equal(checkRequest("privacy", { ...who, type: "access", page: "/records/abc" }).ok, true);
});

test("correction needs the record link, a type and details; proof must be a link", () => {
  const base = { ...who, page: "https://horsegpt.com/records/1", type: "wrong_result", details: "Placed 2nd, not 5th" };
  assert.equal(checkRequest("correction", { ...base, page: "" }).field, "page");
  assert.equal(checkRequest("correction", { ...base, type: "x" }).field, "type");
  assert.equal(checkRequest("correction", { ...base, proof: "my word" }).field, "proof");
  assert.equal(checkRequest("correction", base).ok, true);
});

test("copyright notice needs every DMCA element and a matching signature", () => {
  const full = { ...who, work: "My photo", page: "https://horsegpt.com/p/1", address: "1 Main St", phone: "555", good_faith: "on", accurate: "on", signature: "pat rider" };
  assert.equal(checkRequest("copyright", full).ok, true);
  for (const k of ["work", "page", "address", "phone", "good_faith", "accurate"]) {
    assert.equal(checkRequest("copyright", { ...full, [k]: "" }).field, k, k);
  }
  assert.equal(checkRequest("copyright", { ...full, signature: "Someone Else" }).field, "signature");
});

test("parent request needs child first name, under-13, guardian and consent ticks", () => {
  const full = { ...who, child_first_name: "Ava", under_13: "on", guardian: "on", consent: "on" };
  assert.equal(checkRequest("parent", full).ok, true);
  for (const k of ["child_first_name", "under_13", "guardian", "consent"]) {
    assert.equal(checkRequest("parent", { ...full, [k]: "" }).field, k, k);
  }
});

test("age groups", () => {
  assert.ok(isAgeGroup("under_13") && isAgeGroup("13_17") && isAgeGroup("18_plus"));
  assert.ok(!isAgeGroup("12") && !isAgeGroup(undefined));
});

test("email fallback goes to support only", () => {
  const url = mailtoFallback("privacy", { name: "Pat", type: "delete" }, "pat@example.test");
  assert.match(url, /^mailto:support@horsegpt\.com\?subject=Privacy%20request&body=/);
});

test("legal pages: 19 pages, company only, no personal names, every internal link exists", () => {
  assert.equal(data.pages.length, 19);
  const slugs = new Set(data.pages.map((p) => p.slug));
  const routes = new Set(["requests", "copyright-notice", "corrections", "parent-accounts"]);
  const text = JSON.stringify(data);
  assert.ok(text.includes("Yall Technologies LLC, a Wyoming limited liability company, doing business as HorseGPT"));
  assert.doesNotMatch(text, /kinnon|peck|gmail/i);
  // The only Yalls name allowed is the separate earnings program, Yalls Affiliates (Kinnon, Dec 16).
  assert.doesNotMatch(text.replace(/Yalls Affiliates/g, ""), /yalls/i);
  for (const m of text.matchAll(/\]\(\/legal\/([a-z-]+)/g)) assert.ok(slugs.has(m[1]) || routes.has(m[1]), `missing /legal/${m[1]}`);
});
