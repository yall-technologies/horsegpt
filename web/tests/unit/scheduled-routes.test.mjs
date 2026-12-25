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

test("the site's sign-in check lets every scheduled address through to its own key check", () => {
  const line = read("proxy.ts").split("\n").find((l) => l.startsWith("const PUBLIC_API"));
  const open = [...line.matchAll(/\/(\^.*?\$)\/[,\]]/g)].map((m) => new RegExp(m[1]));
  for (const { path } of jobs) assert.ok(open.some((r) => r.test(path)), `${path} is turned away at sign-in (proxy.ts PUBLIC_API)`);
  assert.ok(!open.some((r) => r.test("/api/cron/anything")), "an unlisted address is open");
});
