import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const jobs = JSON.parse(read("vercel.json")).crons;
const openLine = read("proxy.ts").split("\n").find((line) => line.startsWith("const PUBLIC_API"));

test("every address the scheduler calls exists and gets past the sign-in check", () => {
  assert.ok(jobs.length > 0, "the schedule was read");
  for (const { path } of jobs) {
    assert.ok(existsSync(join(ROOT, "app", path, "route.ts")), `${path} has no route`);
    assert.ok(openLine.includes(`/^${path.replaceAll("/", "\\/")}$/`), `${path} is turned away at sign-in (proxy.ts PUBLIC_API)`);
  }
});

test("the schedule has no address twice", () => {
  const paths = jobs.map((job) => job.path);
  assert.equal(new Set(paths).size, paths.length);
});
