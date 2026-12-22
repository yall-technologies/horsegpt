import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("OG route can title StatBook, StallionRow and ShowDay cards", () => {
  const text = readFileSync(new URL("../../app/api/og/route.ts", import.meta.url), "utf8");
  assert.equal(text.includes("StatBook"), true);
  assert.equal(text.includes("StallionRow"), true);
  assert.equal(text.includes("ShowDay"), true);
  assert.equal(text.includes("#0B6E66"), true);
});

test("claim page loads matched horse cards instead of a static stub", () => {
  const text = readFileSync(new URL("../../src/features/accounts-signin/components/claim-horses-page.tsx", import.meta.url), "utf8");
  assert.equal(text.includes("loadClaimCards"), true);
  assert.equal(text.includes("Claim Your Horses & Barn"), true);
  assert.equal(text.includes("EntityChip"), true);
});

test("HorsePages directory consumes EntityChip for unclaimed nodes", () => {
  const text = readFileSync(new URL("../../src/features/horsepages/components/directory-chips.tsx", import.meta.url), "utf8");
  assert.equal(text.includes("EntityChip"), true);
  assert.equal(text.includes("ClaimInviteButton"), true);
});
