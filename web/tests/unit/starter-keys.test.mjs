// Starter key catalog: yaml names match the Admin Studio list. Values never appear.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { REQUIRED_KEYS, keyState } from "../../src/features/admin-studio/domain/required-keys.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const YAML = readFileSync(join(ROOT, ".blueprint/starter/keys.yaml"), "utf8");

test("keys.yaml names match the Admin Studio starter list", () => {
  const names = [...YAML.matchAll(/^\s+- name: ([A-Z0-9_]+)$/gm)].map((m) => m[1]);
  assert.deepEqual(names, REQUIRED_KEYS.map((k) => k.name));
});

test("runtime keys report present or missing and never a value", () => {
  assert.equal(keyState("NEXT_PUBLIC_SUPABASE_URL", true, { NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co" }), "present");
  assert.equal(keyState("NEXT_PUBLIC_SUPABASE_URL", true, {}), "missing");
  assert.equal(keyState("VERCEL_TOKEN", false, { VERCEL_TOKEN: "secret" }), "pipeline");
});
