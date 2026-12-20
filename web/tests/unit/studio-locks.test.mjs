// Build locks shown in Admin Studio must match the starter rule ids.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILD_RULES, LOCKED_PATHS, isGuardSwitch } from "../../src/features/admin-studio/domain/locks.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const YAML = readFileSync(join(ROOT, ".blueprint/starter/rules.yaml"), "utf8");

test("Admin Studio lock rules match starter rules.yaml ids", () => {
  const ids = [...YAML.matchAll(/^\s+- id: ([a-z0-9-]+)$/gm)].map((m) => m[1]);
  assert.deepEqual(ids, BUILD_RULES.map((r) => r.id));
});

test("locked paths include the gate and hook homes", () => {
  assert.equal(LOCKED_PATHS.includes("scripts/gate.sh"), true);
  assert.equal(LOCKED_PATHS.includes("scripts/hooks/"), true);
  assert.equal(isGuardSwitch("guard_no_md"), true);
  assert.equal(isGuardSwitch("stop_ai"), false);
});
