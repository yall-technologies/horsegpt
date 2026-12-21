import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { verticalPackForHost, PROD_HOSTS } from "../../src/core/hosts.ts";
import { switchesFrom } from "../../src/core/switches/switches-core.ts";
import { scrubPii } from "../../src/core/ai/pii-scrub.ts";
import { nextProvider, BACKUP_BADGE } from "../../src/core/ai/failover.ts";

test("yalls.ai is a production host and uses the multi pack", () => {
  assert.equal(PROD_HOSTS.has("yalls.ai"), true);
  assert.equal(PROD_HOSTS.has("www.yalls.ai"), true);
  assert.equal(verticalPackForHost("yalls.ai"), "multi");
  assert.equal(verticalPackForHost("horsegpt.com"), "equine");
  assert.equal(verticalPackForHost("admin.horsegpt.com"), "equine");
});

test("phone OTP follows the phone_signin flag and stays on when the row is missing", () => {
  assert.equal(switchesFrom([], []).phoneSignIn, true);
  assert.equal(switchesFrom([], [{ key: "phone_signin", enabled: true }]).phoneSignIn, true);
  assert.equal(switchesFrom([], [{ key: "phone_signin", enabled: false }]).phoneSignIn, false);
});

test("PII scrubber masks email and phone", () => {
  const out = scrubPii("Write me at rider@example.com or 512-555-0199");
  assert.equal(out.warned, true);
  assert.match(out.text, /\[email\]/);
  assert.match(out.text, /\[phone\]/);
});

test("PII scrubber leaves an ISO date alone", () => {
  const out = scrubPii('Remind me MOCKTOOL add_reminder {"title":"TEST order feed","date":"2026-12-22"}');
  assert.equal(out.warned, false);
  assert.match(out.text, /2026-12-22/);
  assert.equal(out.text.includes("[phone]"), false);
});

test("AI failover walks ollama to gemini and names the backup badge", () => {
  assert.equal(nextProvider("ollama"), "gemini");
  assert.equal(BACKUP_BADGE, "Answered by backup model");
});

test("Quiet Barn CSS has no gradient fills", () => {
  const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
  assert.equal(css.includes("gradient("), false);
  const roots = ["../../app", "../../src"];
  for (const root of roots) {
    const dir = new URL(root + "/", import.meta.url);
    for (const f of readdirSync(dir, { recursive: true })) {
      if (!/\.(ts|tsx)$/.test(String(f))) continue;
      const text = readFileSync(join(dir.pathname, String(f)), "utf8");
      assert.equal(text.includes("gradient("), false, String(f));
      assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(text), false, String(f));
    }
  }
  assert.match(css, /--color-line: #E6E1D5/);
  assert.match(css, /--color-teal: #0B6E66/);
  assert.match(css, /--color-teal-ink: #095751/);
});

test("claim and join routes share the smart link resolver", () => {
  const claim = readFileSync(new URL("../../src/features/accounts-signin/components/claim-link-page.tsx", import.meta.url), "utf8");
  const join = readFileSync(new URL("../../src/features/accounts-signin/components/join-page.tsx", import.meta.url), "utf8");
  assert.match(claim, /resolveSmartLink/);
  assert.match(join, /resolveSmartLink/);
  assert.match(claim, /smartLinkHint/);
});

test("BL-12: core/ai never imports messages or lockbox PII tables", () => {
  const dir = new URL("../../src/core/ai/", import.meta.url);
  const files = readdirSync(dir, { recursive: true }).filter((f) => String(f).endsWith(".ts"));
  for (const f of files) {
    const text = readFileSync(join(dir.pathname, String(f)), "utf8");
    assert.equal(/horsegpt_lockbox|from\("messages"\)|dm_messages/.test(text), false, String(f));
  }
});
