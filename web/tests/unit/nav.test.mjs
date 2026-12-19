import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { NAV_GROUPS, titleFor } from "../../src/features/app-shell/config/nav.ts";

const items = NAV_GROUPS.flatMap((g) => g.items);
const page = (href) => `app/(app)${href}/page.tsx`;
// "@features/<app>/server" -> its door file; any app's server door works.
const doorOf = (spec) => /^@features\/([a-z0-9-]+)\/server$/.exec(spec)?.[1] ?? null;

// A route file can be a thin wrapper that re-exports a page from its app's door; follow the names it imports to their page files.
function withWrapped(src) {
  const m = /import \{([^}]+)\} from "(@features\/[^"]+)"/.exec(src);
  const app = m && doorOf(m[2]);
  if (!app) return src;
  const names = m[1].split(",").map((x) => x.trim());
  const doorSrc = readFileSync(`src/features/${app}/server.ts`, "utf8");
  const files = [...doorSrc.matchAll(/export \{([^}]+)\} from "\.\/([^"]+)"/g)]
    .filter((e) => e[1].split(",").some((x) => names.includes(x.trim())))
    .map((e) => `src/features/${app}/${e[2]}.tsx`);
  return [src, ...files.filter(existsSync).map((x) => readFileSync(x, "utf8"))].join("\n");
}

test("every menu label is the title of the page it opens (tab title and heading)", () => {
  for (const n of items) {
    const f = page(n.href);
    assert.ok(existsSync(f), `${n.href} has a page`);
    const src = withWrapped(readFileSync(f, "utf8"));
    const meta = /[mM]etadata[^;]*?title: "([^"]+)"/.exec(src)?.[1];
    assert.equal(meta, n.label, `${n.href}: menu says "${n.label}", tab title says "${meta}"`);
    const h = /<PageHeader[^>]*?\btitle="([^"]+)"/.exec(src)?.[1];
    if (h) assert.equal(h, n.label, `${n.href}: menu says "${n.label}", page heading says "${h}"`);
  }
});

test("menu labels are all different, and every group has a name", () => {
  const labels = items.map((n) => n.label);
  assert.equal(new Set(labels).size, labels.length, "duplicate menu label");
  assert.equal(new Set(items.map((n) => n.href)).size, items.length, "duplicate menu link");
  for (const g of NAV_GROUPS) assert.ok(g.label && g.items.length > 0);
});

test("the vet page is the only menu item hidden from non-pros, and notifications carries the unread badge", () => {
  assert.deepEqual(items.filter((n) => n.pro).map((n) => n.href), ["/vet"]);
  assert.deepEqual(items.filter((n) => n.badge).map((n) => n.href), ["/notifications"]);
});

test("top-bar title uses the most specific menu item", () => {
  assert.equal(titleFor("/event/tickets"), "My tickets");
  assert.equal(titleFor("/event"), "Event visits and live");
  assert.equal(titleFor("/events"), "Events");
});
