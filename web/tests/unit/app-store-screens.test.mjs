// Every signed-in page belongs to an app, so opens are counted and an app's page can list its screens. The addresses are read from the folders.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MADE_LINKS } from "../../src/features/app-store/domain/made-links.ts";
import { appsAt, screensOf } from "../../src/features/app-store/config/screens.ts";
import { STORE } from "../../src/features/catalog.ts";
import { MOVED_SCREENS } from "../../src/core/config/moved-screens.ts";

const APP = new URL("../../app/(app)", import.meta.url).pathname;
const anywhere = readdirSync(join(APP, ".."), { recursive: true }).filter((f) => /(^|\/)page\.tsx$/.test(f)).map((f) => `/${f.replace(/\([^)]*\)\//g, "").replace(/\/?page\.tsx$/, "")}`);
const pages = readdirSync(APP, { recursive: true }).filter((f) => /(^|\/)page\.tsx$/.test(f)).map((f) => `/${f.replace(/\/?page\.tsx$/, "")}`);

test("every signed-in page has an app", () => {
  assert.ok(pages.length > 100, "the folders were read");
  assert.deepEqual(pages.filter((p) => p !== "/" && !(p in MOVED_SCREENS) && appsAt(p).length === 0), []);
});
test("a page inside a smaller app counts for that one first", () => {
  assert.equal(appsAt("/ride/log")[0], "ridelog");
  assert.ok(appsAt("/ride/log").includes("riding-training"));
  assert.deepEqual(appsAt("/no-such-page"), []);
});
test("an app's own screens are real pages", () => {
  for (const id of Object.keys(STORE)) for (const s of screensOf(id)) assert.ok(anywhere.some((p) => p === s || p.startsWith(`${s}/`)) || s === "/id", `${id}: ${s}`); // "/id" sends people on to a record
});
test("every screen a button in a made app can open is a real page that hasn't moved", () => {
  for (const { href } of MADE_LINKS) { assert.ok(pages.includes(href), href); assert.equal(MOVED_SCREENS[href], undefined, href); }
});
test("the Apps list starts with the names, words and addresses the code has", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261228010000_horsegpt_app_catalog.sql", import.meta.url), "utf8");
  const said = (s) => `'${s.replaceAll("'", "''")}'`;
  const rows = [...sql.matchAll(/^  \('([a-z0-9-]+)', ('(?:[^']|'')*'), ('(?:[^']|'')*'), ('(?:[^']|'')*'), '[^']*', '[^']*', '[^']*', ('[^']*'), \d+,/gm)];
  assert.ok(rows.length > 50, `only ${rows.length} apps read`);
  for (const [, id, ...row] of rows) { const a = STORE[id]; assert.deepEqual(row, [a.storeName, a.tagline, a.description, a.universalPath].map(said), id); }
});
test("the database allows the same screens on a made app's buttons", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261228010100_horsegpt_mini_apps.sql", import.meta.url), "utf8");
  const list = /function horsegpt\.mini_app_screens\(\)[\s\S]*?array\[([\s\S]*?)\]/.exec(sql)[1];
  assert.deepEqual([...list.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort(), MADE_LINKS.map((l) => l.href).sort());
});
test("the sale counter, deal papers and crew pay close with the Marketplace", () => {
  for (const path of ["/pos", "/deal-papers", "/crew"]) assert.deepEqual(appsAt(path), ["marketplace"], path);
});
