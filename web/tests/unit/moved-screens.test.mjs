// One screen per job: an address in MOVED_SCREENS opens the older screen, and nothing in the app still sends people to the copy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MOVED_SCREENS, movedTo } from "../../src/core/config/moved-screens.ts";
import { NAV } from "../../src/features/app-shell/config/nav.ts";
import { currentPins } from "../../src/features/app-store/domain/current-pins.ts";
import { STORE } from "../../src/features/catalog.ts";

const root = new URL("../../", import.meta.url).pathname;
const hasMoved = (path) => movedTo(path) !== undefined;
const page = (path) => existsSync(join(root, "app/(app)", path, "page.tsx"));
const files = (dir) => readdirSync(join(root, dir), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(dir, f));

test("every moved address was a screen, and opens a screen that exists and hasn't moved itself", () => {
  for (const [from, to] of Object.entries(MOVED_SCREENS)) {
    assert.ok(page(from), `${from} has no page, so the line does nothing`);
    assert.ok(page(to), `${from} opens ${to}, which has no page`);
    assert.ok(!hasMoved(to), `${from} opens ${to}, which has moved too`);
  }
});

test("the proxy sends moved addresses on with a temporary redirect, so taking a line out undoes it", () => {
  const proxy = readFileSync(join(root, "proxy.ts"), "utf8");
  assert.match(proxy, /const moved = movedTo\(request\.nextUrl\.pathname\);\s*if \(moved\) \{[^}]*to\.pathname = moved;\s*return NextResponse\.redirect\(to\);/);
});

test("the menu and every link outside the copies' own folders skip the copies", () => {
  assert.deepEqual(NAV.filter((n) => hasMoved(n.href)), []);
  const copies = new RegExp("(?:(?:href|action)[=:]\\s*\\{?|(?:push|replace|redirect)\\()[\"'`](" + Object.keys(MOVED_SCREENS).join("|") + ")[\"'`?#]");
  const own = /features\/(corral|barnboss|vetvault|stallionrow|papertrail|invites-affiliates|clubs|academy|safehaven|herdbook|ranchwatch|daysheet|haulroute|runclock|rideout|ridelog|posttime|prodesk|showoffice|safety)\/|showday-page|packet-page|tradingpost-page/;
  const found = [...files("app"), ...files("src")].filter((f) => !own.test(f) && copies.test(readFileSync(join(root, f), "utf8")));
  assert.deepEqual(found, []);
});

test("a pinned app whose screen moved becomes the app that holds it, once, and takes no dead slot", () => {
  assert.deepEqual(currentPins(["corral", "social-feed", "money"]), ["social-feed", "money"]);
  const moved = Object.entries(STORE).filter(([, row]) => hasMoved(row.universalPath)).map(([id]) => id);
  assert.ok(moved.length > 0);
  for (const id of currentPins(moved)) assert.ok(!hasMoved(STORE[id].universalPath), `${id} has moved`);
});
