import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const paths = [...read("src/core/jobs/schedule.ts").match(/SCHEDULED[^[]*\[\]? = \[([^\]]*)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);

test("every address the scheduler calls has a route that always runs fresh, and none is listed twice", () => {
  assert.ok(paths.length > 0, "the list was read");
  for (const path of paths) {
    const file = join("app", path, "route.ts");
    assert.ok(existsSync(join(ROOT, file)), `${path} has no route`);
    assert.match(read(file), /dynamic = "force-dynamic"/, `${path} could answer from a saved copy`);
  }
  assert.equal(new Set(paths).size, paths.length);
});

test("every timed route is on the list", () => {
  const routes = readdirSync(join(ROOT, "app/api/cron")).map((name) => `/api/cron/${name}`);
  assert.deepEqual(paths.filter((path) => path.startsWith("/api/cron/")).sort(), routes.sort());
});

test("the schedule calls exactly the addresses on the list, from the day the site has one", () => {
  const called = existsSync(join(ROOT, "vercel.json")) ? JSON.parse(read("vercel.json")).crons.map((job) => job.path) : paths;
  assert.deepEqual([...called].sort(), [...paths].sort());
});

test("the site's sign-in check lets every scheduled address through to its own key check", () => {
  const line = read("proxy.ts").split("\n").find((l) => l.startsWith("const PUBLIC_API"));
  const open = [...line.matchAll(/\/(\^.*?\$)\/[,\]]/g)].map((m) => new RegExp(m[1]));
  for (const path of paths) assert.ok(open.some((r) => r.test(path)), `${path} is turned away at sign-in (proxy.ts PUBLIC_API)`);
  assert.ok(!open.some((r) => r.test("/api/cron/anything")), "an unlisted address is open");
});
