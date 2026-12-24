// One page per record: short addresses lead to the full page. No untrue "Verified" badge, no gradient, no ID codes in Corral.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("short addresses go to the record's own page", () => {
  assert.match(read("app/(app)/h/[slug]/page.tsx"), /redirect\(entityHref\("horse", slug\)\)/);
  assert.match(read("app/(app)/p/[slug]/page.tsx"), /redirect\(`\/profiles\//);
  assert.match(read("app/(app)/e/[slug]/page.tsx"), /redirect\(`\/events\//);
  assert.match(read("app/(app)/u/[handle]/page.tsx"), /redirect\(`\/members\//);
});

test("a claimed page never says Verified, and there is no gradient", () => {
  for (const file of ["src/core/ui/page-shell.tsx", "src/core/ui/entity-shell.tsx"]) assert.doesNotMatch(read(file), /verified|gradient/i);
});

test("Corral shows plain words and names, never ID codes", () => {
  assert.doesNotMatch(read("src/features/corral/components/feed-page.tsx"), /graph-ranked|2nd-degree/);
  assert.doesNotMatch(read("src/features/corral/components/post-as-switcher.tsx"), /fan-out|fans out/);
  for (const file of ["load-feed", "load-managed-pages"]) assert.doesNotMatch(read(`src/features/corral/services/${file}.ts`), /\.slice\(/);
});
