import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const APP = new URL("../../app/", import.meta.url).pathname;
const pages = readdirSync(APP, { recursive: true }).filter((f) => f.endsWith("page.tsx"));
const read = (f) => readFileSync(join(APP, f), "utf8");
const titled = (code) => /generateMetadata|[mM]etadata\b/.test(code);

test("every screen has a title of its own, or only sends you on", () => {
  // Set-up screens share the title of app/setup/layout.tsx, and /records sends you on from inside its app.
  const bare = pages.filter((f) => !titled(read(f)) && !/redirect\(/i.test(read(f)) && !f.startsWith("setup/") && f !== "(app)/records/page.tsx");
  assert.deepEqual(bare, []);
});

test("a page about one record is titled with that record's name", () => {
  const ONE = ["horse/[slug]", "horses/[id]", "members/[handle]", "events/[slug]", "event/[id]", "groups/[slug]", "market/[id]", "jobs/[id]", "businesses/[slug]"];
  const plain = ONE.filter((d) => !/generateMetadata/.test(read(`(app)/${d}/page.tsx`)));
  assert.deepEqual(plain, []);
});
