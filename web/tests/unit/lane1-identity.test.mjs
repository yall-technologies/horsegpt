import { test } from "node:test";
import assert from "node:assert/strict";
import { isUsernameJoin, usernameFromJoin } from "../../src/features/accounts-signin/domain/join-code.ts";
import { scrubPii } from "../../src/core/ai/pii-scrub.ts";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

test("join/@username is a reusable invite handle", () => {
  assert.equal(isUsernameJoin("@barn_kid"), true);
  assert.equal(usernameFromJoin("@barn_kid"), "barn_kid");
  assert.equal(isUsernameJoin("HOUSECODE"), false);
});

test("DM scrubber removes phone and email but keeps ISO dates", () => {
  const out = scrubPii("Call 555-201-3344 or a@b.co on 2026-12-22");
  assert.equal(out.warned, true);
  assert.equal(out.text.includes("555-201-3344"), false);
  assert.equal(out.text.includes("2026-12-22"), true);
});

test("Lane 1 manifests declare the graph contract", () => {
  const root = new URL("../../src/features/", import.meta.url);
  for (const name of ["accounts-signin", "messages", "corral", "horsepages", "crm", "business-studio", "yallsify", "clubs", "academy", "safety", "invites-affiliates"]) {
    const text = readFileSync(join(root.pathname, name, "manifest.ts"), "utf8");
    for (const field of ["ownedNodeTypes", "consumedNodeTypes", "emittedEvents", "graphPathways", "aiTools"]) {
      assert.equal(text.includes(`${field}:`), true, `${name} missing ${field}`);
    }
  }
});

test("Lane 1 migrations stay in the exclusive timestamp band and have undo files", () => {
  const mig = new URL("../../supabase/migrations/", import.meta.url);
  const undo = new URL("../../supabase/undo/", import.meta.url);
  const files = readdirSync(mig).filter((f) => f.startsWith("2026122101"));
  assert.equal(files.length > 0, true);
  for (const file of files) {
    const stamp = file.slice(0, 14);
    assert.equal(stamp >= "20261221010100" && stamp <= "20261221019900", true, file);
    readFileSync(new URL(`UNDO_${file}`, undo));
  }
});
