// Search engines may list only pages that open without signing in, and only while the Admin switch is on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SEARCH_PAGES, isSearchPage } from "../../src/core/config/search-pages.ts";

const root = new URL("../../", import.meta.url).pathname;
const read = (f) => readFileSync(join(root, f), "utf8");

test("every page a search engine may list exists and opens signed out", () => {
  const open = [...read("proxy.ts").match(/const PUBLIC = \[([\s\S]*?)\];/)[1].matchAll(/\/(\^(?:\\.|[^/\\])*)\//g)].map((m) => new RegExp(m[1]));
  assert.ok(open.length > 10);
  for (const path of [...SEARCH_PAGES, "/legal/corrections"]) {
    assert.ok(existsSync(join(root, "app", path, "page.tsx")), path);
    assert.ok(open.some((r) => r.test(path)), `${path} asks for sign-in`);
  }
});

test("member, admin, invite and share pages are never listed", () => {
  for (const path of ["/horses", "/horses/a-1", "/admin", "/studio", "/join/abc", "/claim/abc", "/sign-in", "/legal/a/b", "/api/health"]) assert.equal(isSearchPage(path), false, path);
});

test("nothing fixed in the code opens or closes the site to search engines", () => {
  assert.ok(!existsSync(join(root, "public/robots.txt")), "a robots.txt file would win over the switch");
  assert.doesNotMatch(read("app/layout.tsx"), /robots:/);
  assert.match(read("proxy.ts"), /if \(!listed\) out\.headers\.set\("x-robots-tag", NO_SEARCH\)/);
});
