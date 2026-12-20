// Order law reads a fixture in unit tests, and refuses to invent status when no database URL is set.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const FIXTURE = "scripts/playbook/fixtures/roadmap-order.json";

test("template check passes on the locked playbooks", () => {
  const run = spawnSync("python3", ["scripts/playbook/template_check.py"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test("builder prints the next approved story from the fixture", () => {
  const run = spawnSync("python3", ["scripts/builder/next.py", "--fixture", FIXTURE], { cwd: ROOT, encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /item: S-0-03-01/);
  assert.match(run.stdout, /playbook: /);
  assert.match(run.stdout, /branch: feat\//);
});

test("builder refuses to run when the live database URL is missing", () => {
  const env = { ...process.env };
  for (const key of ["SUPABASE_DB_URL_READONLY", "SUPABASE_DB_URL", "DATABASE_URL", "DB_URL", "PLAYBOOK_ORDER_FIXTURE"]) {
    delete env[key];
  }
  const run = spawnSync("python3", ["scripts/builder/next.py"], { cwd: ROOT, encoding: "utf8", env });
  assert.notEqual(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout + run.stderr, /refusing to invent status from the seed SQL/);
});
