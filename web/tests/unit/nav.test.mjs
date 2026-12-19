import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { NAV_GROUPS, titleFor } from "../../src/features/app-shell/config/nav.ts";

const items = NAV_GROUPS.flatMap((g) => g.items);
const page = (href) => `app/(app)${href}/page.tsx`;

test("every menu label is the title of the page it opens (tab title and heading)", () => {
  for (const n of items) {
    const f = page(n.href);
    assert.ok(existsSync(f), `${n.href} has a page`);
    const src = readFileSync(f, "utf8");
    const meta = /metadata[^;]*?title: "([^"]+)"/.exec(src)?.[1];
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
