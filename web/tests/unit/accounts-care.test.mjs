import { test } from "node:test";
import assert from "node:assert/strict";
import { deviceName } from "../../src/features/accounts-signin/domain/device-name.ts";
import { cleanHandle, EMAIL } from "../../src/features/accounts-signin/domain/account-care.ts";
import { parentSays } from "../../src/features/accounts-signin/domain/parent-links.ts";
import { deviceHeader } from "../../src/core/supabase/device-header.ts";

test("a browser's own words become a device a member knows", () => {
  const cases = [
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1", "iPhone, Safari"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) CriOS/140.0 Mobile Safari/604.1", "iPhone, Chrome"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36 Edg/140.0", "Windows computer, Edge"],
    ["Mozilla/5.0 (Linux; Android 16; SM-S931U) SamsungBrowser/28.0 Chrome/130.0 Mobile Safari/537.36", "Android, Samsung Internet"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/19.0 Safari/605.1.15", "Mac, Safari"],
    ["node", "Older sign-in (device not saved)"], ["", "Older sign-in (device not saved)"], ["curl/8", "A device we don't recognize"],
  ];
  for (const [agent, words] of cases) assert.equal(deviceName(agent), words);
});
test("the browser is passed to the sign-in service, cut to size, and left out when unknown", () => {
  assert.deepEqual(deviceHeader("Mozilla"), { "User-Agent": "Mozilla" });
  assert.equal(deviceHeader("x".repeat(5000))["User-Agent"].length, 400);
  for (const none of [null, undefined, "", "  "]) assert.deepEqual(deviceHeader(none), {});
});
test("a member's name is read from a name, an @name or a pasted link", () => {
  for (const typed of ["sample-rider", " @Sample-Rider ", "https://horsegpt.com/members/sample-rider?x=1", "/members/sample-rider/"]) assert.equal(cleanHandle(typed), "sample-rider");
  assert.equal(cleanHandle("   "), "");
});
test("emails are checked before they are sent anywhere", () => {
  assert.ok(EMAIL.test("a@example.test"));
  for (const bad of ["a@b", "a b@example.test", "@example.test"]) assert.ok(!EMAIL.test(bad), bad);
});
test("every answer the parent screens can get is said in plain words, never a code", () => {
  for (const code of ["HG_OFF", "HG_NOT_MINOR", "HG_ADULT_ONLY", "HG_ASK_LIMIT", "HG_PARENT_MAX", "HG_ALREADY", "HG_OWN_ITEM", "HG_REASON", "HG_NOT_FOUND"])
    assert.ok(!/HG_|didn't work/.test(parentSays(`${code}: x`)), code);
  assert.equal(parentSays("boom"), "That didn't work. Try again.");
});
