import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the wallet records the member's real inviter, never an empty one it didn't look up", () => {
  const page = readFileSync(new URL("../../src/features/plans-billing/components/wallet-page.tsx", import.meta.url), "utf8");
  assert.match(page, /p_inviter: own\.invited_by/);
  assert.doesNotMatch(page, /p_inviter: null/);
});
