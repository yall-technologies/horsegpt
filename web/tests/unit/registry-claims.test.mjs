// Unit tests for "Claim this page" words and rules (lib/registry-claims-core.ts).
//   node --test tests/unit/registry-claims.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { CLAIM_MESSAGES, claimMessageKey, isClaimRole, roleWord } from "../../lib/registry-claims-core.ts";

test("roles: person pages are 'self' only; horses take owner/breeder/trainer/rider", () => {
  assert.equal(isClaimRole("person", "self"), true);
  assert.equal(isClaimRole("person", "owner"), false);
  assert.equal(isClaimRole("horse", "owner"), true);
  assert.equal(isClaimRole("horse", "self"), false);
  assert.equal(isClaimRole("horse", "stallion_owner"), false);
  assert.equal(roleWord("self"), "This is me");
});

test("database errors map to a message the page has", () => {
  for (const [err, key] of [["HG_PHONE_NOT_VERIFIED: add", "phone_needed"], ["HG_CLAIM_OPEN: you", "claim_open"], ["HG_CLAIM_LIMIT: 5", "limit"],
    ["HG_ALREADY_YOURS", "already_yours"], ["HG_ALREADY_CLAIMED: x", "already_claimed"], ["HG_NOT_OPEN", "not_open"], ["boom", "failed"]]) {
    assert.equal(claimMessageKey(err), key);
    assert.ok(CLAIM_MESSAGES[key], key);
  }
});

test("no message mentions a phone number or email address", () => {
  for (const m of Object.values(CLAIM_MESSAGES)) assert.doesNotMatch(m.text, /\d{3}.?\d{3}.?\d{4}|@/);
});
