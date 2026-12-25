import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const jobs = JSON.parse(read("vercel.json")).crons;

test("every address the scheduler calls has a route that always runs fresh, and none is listed twice", () => {
  assert.ok(jobs.length > 0, "the schedule was read");
  for (const { path } of jobs) {
    const file = join("app", path, "route.ts");
    assert.ok(existsSync(join(ROOT, file)), `${path} has no route`);
    assert.match(read(file), /dynamic = "force-dynamic"/, `${path} could answer from a saved copy`);
  }
  assert.equal(new Set(jobs.map((job) => job.path)).size, jobs.length);
});

test("every timed route is on the schedule", () => {
  const listed = new Set(jobs.map((job) => job.path));
  for (const name of ["reminders", "rulebook", "papers", "jobs"]) assert.ok(listed.has(`/api/cron/${name}`), name);
});

test("the site's front door reads the schedule itself, so a scheduled address is never turned away", () => {
  assert.match(read("proxy.ts"), /!isScheduled\(path\)/);
  assert.match(read("src/core/jobs/schedule.ts"), /vercel\.json/);
});
