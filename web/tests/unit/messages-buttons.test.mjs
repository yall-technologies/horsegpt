// Messages W30: card buttons open paths inside HorseGPT only, and Messages holds no money logic (BL-30).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { isChatButton, isInsidePath } from "../../src/features/messages/domain/button.ts";

test("buttons: inside paths only, known kinds only", () => {
  assert.ok(isInsidePath("/marketplace/abc?x=1"));
  for (const p of ["https://example.test", "//example.test", "/a//b", "javascript:alert(1)", "/"]) assert.equal(isInsidePath(p), false, p);
  assert.ok(isChatButton({ kind: "offer", label: "Make offer", app: "marketplace", path: "/marketplace/1" }));
  assert.equal(isChatButton({ kind: "hack", label: "x", app: "marketplace", path: "/x" }), false);
});

test("no money logic in Messages (amounts, charges and wallets live in Plans and Billing)", () => {
  const root = new URL("../../src/features/messages/", import.meta.url).pathname;
  const files = readdirSync(root, { recursive: true }).filter((f) => /\.(ts|tsx)$/.test(String(f)));
  const bad = files.filter((f) => /stripe|amount_cents|\bcharge\(|wallet_debit|payment_intent/i.test(readFileSync(root + f, "utf8")));
  assert.deepEqual(bad, []);
});
