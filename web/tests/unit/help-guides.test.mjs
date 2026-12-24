// Guides: their words are split right, every screen they send people to exists, and every button they name is really in the app.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { areaWords, guideBlocks } from "../../src/features/admin-support/domain/guide-blocks.ts";

const SQL = readFileSync("supabase/migrations/20261224196000_horsegpt_help_guides.sql", "utf8").split("-- Staff add")[0];

test("steps, points and plain lines come apart in order", () => {
  assert.deepEqual(guideBlocks("Hello.\n1. One\n2. Two\n\n- A point\nBye."), [
    { kind: "text", text: "Hello." }, { kind: "steps", items: ["One", "Two"] }, { kind: "points", items: ["A point"] }, { kind: "text", text: "Bye." }]);
  assert.equal(areaWords("event_producers"), "Event producers");
});

test("every screen a guide points to exists", () => {
  const screens = [...new Set([...SQL.matchAll(/'(\/[a-z/-]+)'/g)].map((m) => m[1]))];
  assert.ok(screens.length >= 7);
  for (const s of screens) assert.ok(existsSync(`app/(app)${s}/page.tsx`), `${s} has no page`);
});

test("every button or heading a guide names is in the app's own words", () => {
  const code = execFileSync("git", ["grep", "-h", "", "--", "app", "components", "src"], { encoding: "utf8", maxBuffer: 1e9 }).replaceAll("&apos;", "'").replaceAll("&rsquo;", "'");
  const named = [...new Set([...SQL.matchAll(/"([^"]+)"/g)].map((m) => m[1].replaceAll("''", "'")))];
  assert.ok(named.length > 40);
  assert.deepEqual(named.filter((w) => !code.includes(w)), []);
});
