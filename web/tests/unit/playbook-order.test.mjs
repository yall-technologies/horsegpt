// Order law reads horsegpt.roadmap_items seed when DATABASE_URL is unset.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");

test("template check passes on the locked playbooks", () => {
  const run = spawnSync("python3", ["scripts/playbook/template_check.py"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("builder prints the next approved story and its playbook", () => {
  const run = spawnSync("python3", ["scripts/builder/next.py"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /item: S-/);
  assert.match(run.stdout, /playbook: /);
  assert.match(run.stdout, /branch: feat\//);
});
