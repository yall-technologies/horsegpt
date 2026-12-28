// The Apps list: pins, search, groups, second names, and the words members read when a save is refused.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findApps, grouped, listed, movePin, pinned, picksOf, recent, withPin } from "../../src/features/app-store/domain/lists.ts";
import { fromMade, resolveApps } from "../../src/features/app-store/domain/resolve-apps.ts";
import { phonePins } from "../../src/features/app-store/domain/phone-pins.ts";
import { seedRows } from "../../src/features/app-store/domain/seed-rows.ts";
import { plainAppError } from "../../src/features/app-store/domain/plain-error.ts";

const row = (key, extra = {}) => ({ ...seedRows()[0], app_key: key, name: key, tagline: "", description: "", category: "Tools", home_path: `/${key}`, in_store: true, is_on: true, pin_order: null, ...extra });

test("two apps that are one screen get one tile, and the second name still finds it", () => {
  const apps = resolveApps([row("feed", { sort_order: 1 }), row("corral", { sort_order: 2, home_path: "/corral" })]);
  assert.equal(apps[1].sameAs, "feed");
  assert.deepEqual(listed(apps).map((a) => a.key), ["feed"]);
  assert.deepEqual(findApps(apps, "corr").map((a) => a.key), ["corral"]);
  assert.deepEqual(pinned(apps, { pins: ["corral", "feed"], hidden: [], onPage: [] }).map((a) => a.key), ["feed"]);
});
test("an app that is off leaves the list, search and pins", () => {
  const apps = resolveApps([row("hay", { is_on: false, pin_order: 1 })]);
  assert.equal(listed(apps).length + findApps(apps, "hay").length + pinned(apps, picksOf(apps)).length, 0);
});
test("search puts names first, and groups keep their order", () => {
  const apps = resolveApps([row("aa", { sort_order: 1, description: "hay", category: "Tools" }), row("hay", { sort_order: 2, category: "Horses" })]);
  assert.deepEqual(findApps(apps, " HAY ").map((a) => a.key), ["hay", "aa"]);
  assert.deepEqual(grouped(apps).map((g) => g.category), ["Horses", "Tools"]);
});
test("pins stop at the limit and move one place", () => {
  assert.equal(withPin(["a"], "b", true, 1), null);
  assert.deepEqual(withPin(["a", "b"], "a", false, 1), ["b"]);
  assert.deepEqual(movePin(["a", "b"], "b", -1), ["b", "a"]);
  assert.deepEqual(movePin(["a", "b"], "a", -1), ["a", "b"]);
});
test("opened lately is newest first and only so many", () => {
  const apps = resolveApps([row("a", { last_opened_at: "2026-01-01T00:00:00Z" }), row("b", { last_opened_at: "2026-02-01T00:00:00Z" }), row("c")]);
  assert.deepEqual(recent(apps, 1).map((a) => a.key), ["b"]);
});
test("a made app opens its own page and a strange picture falls back", () => {
  const a = fromMade({ id: "x", app_key: "mini-x", name: "N", tagline: "T", category: "Tools", icon: "nope", tone: "teal", maker: "Sam", pin_order: null });
  assert.equal(a.href, "/apps/made/x"); assert.equal(a.icon, "areas"); assert.equal(a.made, true);
});
test("a refused save is said in plain words, never the database's", () => {
  assert.equal(plainAppError("HG_TOO_MANY: pins"), "Your pins are full. Take one off first.");
  assert.equal(plainAppError("HG_BAD_VALUE: fill in Bales"), "Fill in Bales.");
  assert.match(plainAppError("HG_NEEDS_OTHER: about your own"), /^This is about something of yours/);
  assert.match(plainAppError("HG_NEEDS_OTHER: your own app"), /^You made this app/);
  assert.doesNotMatch(plainAppError("duplicate key value violates"), /duplicate|HG_/);
});
test("pins from a phone keep the ones the account can take, so one bad pin doesn't lose the rest", () => {
  const apps = resolveApps([row("a"), row("b", { pinnable: false }), row("c"), row("d")]);
  assert.deepEqual(phonePins(["a", "b", "gone", 7, "c", "a", "d"], apps, 2), ["a", "c"]);
  assert.deepEqual(phonePins(null, apps, 8), []);
});
