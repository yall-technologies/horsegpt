import test from "node:test";
import assert from "node:assert/strict";
import { isHandle, isOldMemberNumber, memberHref } from "../../src/features/social-feed/domain/member-handle.ts";

test("a handle is 12 lower-case letters or digits", () => {
  assert.equal(isHandle("a1b2c3d4e5f6"), true);
  assert.equal(isHandle("A1B2C3D4E5F6"), false);
  assert.equal(isHandle("a1b2c3d4e5f"), false);
  assert.equal(isHandle("a1b2c3d4e5f6g"), false);
  assert.equal(isHandle("12"), false);
  assert.equal(isHandle("../etc/pass"), false);
});

test("old member numbers are recognised so they can be refused or sent on", () => {
  assert.equal(isOldMemberNumber("2"), true);
  assert.equal(isOldMemberNumber("1024"), true);
  assert.equal(isOldMemberNumber("a1b2c3d4e5f6"), false);
  assert.equal(isOldMemberNumber("123456789012"), true);
  assert.equal(isOldMemberNumber("1234567890123"), false);
});

test("a handle that is all digits is still a handle, not an old number (12 digits)", () => {
  // 12 digits matches both shapes; handles are generated hex so a numeric-only code is possible but the
  // page tries the handle first, so it resolves as a handle.
  assert.equal(isHandle("123456789012"), true);
});

test("memberHref builds the public address and gives no link without a handle", () => {
  assert.equal(memberHref("a1b2c3d4e5f6"), "/members/a1b2c3d4e5f6");
  assert.equal(memberHref("a1b2c3d4e5f6", "/followers"), "/members/a1b2c3d4e5f6/followers");
  assert.equal(memberHref(null), "");
  assert.equal(memberHref(undefined), "");
});
