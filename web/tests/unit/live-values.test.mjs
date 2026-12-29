import { test } from "node:test";
import assert from "node:assert/strict";
import { SettingMissing, liveValues, namesInGroups, textIn } from "../../src/core/policy/live-values.ts";

test("a missing setting stops the caller; one Admin cleared is empty text", () => {
  const values = liveValues([{ key: "words", value: "is colicking" }, { key: "cleared", value: null }, { key: "days", value: 3 }]);
  assert.deepEqual([textIn(values, "words"), textIn(values, "cleared")], ["is colicking", ""]);
  assert.throws(() => textIn(values, "gone"), SettingMissing);
  assert.throws(() => textIn(values, "days"), SettingMissing);
});

test("the setting names are asked for in groups that each fit in one web address, with none lost", () => {
  const names = Array.from({ length: 1200 }, (_, i) => `a_setting_with_a_long_name_${i}`);
  const groups = namesInGroups(names);
  assert.deepEqual(groups.flat(), names);
  for (const g of groups) assert.ok(encodeURIComponent(g.join(",")).length < 8000);
  assert.deepEqual(namesInGroups([]), []);
});
