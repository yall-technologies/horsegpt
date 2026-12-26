// Every link in the admin menu, and every address an admin screen loads its data from, must open on admin.horsegpt.com.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ADMIN_HOST, adminHostAllows, studioPathForHost } from "../../src/core/hosts.ts";

const ROOT = new URL("../..", import.meta.url).pathname;
const ADMIN_SOURCES = ["components/admin", "src/features/admin-studio", "src/features/admin-support", "app/(studio)", "app/(app)/admin"];

const read = (path) => readFileSync(join(ROOT, path), "utf8");
const matches = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1]);
const sourceFiles = (dir) => readdirSync(join(ROOT, dir), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f));

test("every admin menu link opens a page that exists on the admin site", () => {
  const links = matches(read("src/features/admin-studio/domain/nav-pillars.ts"), /href: "([^"]+)"/g);
  assert.ok(links.includes("/admin/command-center"), "the menu was read");
  for (const link of links) {
    const studio = studioPathForHost(ADMIN_HOST, link);
    const page = studio ? `app/(studio)${studio}/page.tsx` : `app/(app)${link}/page.tsx`;
    assert.equal(adminHostAllows(link), true, `${link} is refused on ${ADMIN_HOST}`);
    assert.equal(existsSync(join(ROOT, page)), true, `${link} has no page at ${page}`);
  }
});

test("every data address an admin screen calls answers on the admin site", () => {
  // An app's manifest lists its addresses, the scheduler's too; it calls none of them.
  const calls = ADMIN_SOURCES.flatMap(sourceFiles).filter((f) => !f.endsWith("manifest.ts")).flatMap((file) => matches(read(file), /["'`](\/api\/[\w/-]+)/g));
  assert.ok(calls.includes("/api/admin/command-center"), "the screens were read");
  for (const call of new Set(calls)) assert.equal(adminHostAllows(call), true, `${call} is refused on ${ADMIN_HOST}`);
});

test("only the Live Numbers route opens under /api/admin", () => {
  for (const path of ["/api/admin", "/api/admin/anything", "/api/admin/command-center/more"]) assert.equal(adminHostAllows(path), false, path);
});
