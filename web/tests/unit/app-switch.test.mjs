import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appIsOn } from "../../src/core/switches/app-switch-core.ts";

test("an app hides only when its own switch says off", () => {
  const rows = [{ key: "app_my_horses", enabled: false }, { key: "app_learn", enabled: true }];
  assert.equal(appIsOn(rows, "app_my_horses"), false);
  assert.equal(appIsOn(rows, "app_learn"), true);
  assert.equal(appIsOn([], "app_my_horses"), true, "a missing row keeps the app open");
  assert.equal(appIsOn(null, "app_my_horses"), true, "a failed read keeps the app open");
});

test("the switched-off note is in Spanish too", () => {
  const es = JSON.parse(readFileSync(new URL("../../src/core/i18n/es-ui.json", import.meta.url), "utf8"));
  const layout = readFileSync(new URL("../../app/(app)/horses/layout.tsx", import.meta.url), "utf8");
  for (const [, words] of layout.matchAll(/(?:title|body)="([^"]+)"/g)) assert.ok(es[words], words);
});
