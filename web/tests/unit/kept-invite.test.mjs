import { test } from "node:test";
import assert from "node:assert/strict";
import { asInviteCode, inviteToKeep } from "../../src/features/accounts-signin/domain/kept-invite.ts";

test("only something shaped like an invite is kept or linked to", () => {
  assert.equal(asInviteCode("@barn_kid"), "@barn_kid");
  assert.equal(asInviteCode("Abc-123_xyz0"), "Abc-123_xyz0");
  for (const bad of ["", "ab", "../../evil", "a b c d", "//evil.example", "x".repeat(41), null, undefined, 7]) assert.equal(asInviteCode(bad), null);
});
test("first: the invite opened first keeps its credit while it works", () => {
  assert.equal(inviteToKeep("@first", true, "@second", "first"), "@first");
  assert.equal(inviteToKeep("@first", false, "@second", "first"), "@second");
  assert.equal(inviteToKeep(null, false, "@second", "first"), "@second");
});
test("last: the newest invite takes over", () => {
  assert.equal(inviteToKeep("@first", true, "@second", "last"), "@second");
});
