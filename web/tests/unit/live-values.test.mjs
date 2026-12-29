import { test } from "node:test";
import assert from "node:assert/strict";
import { SettingMissing, LETTERS_PER_READ, liveValues, readGroups, textIn } from "../../src/core/policy/live-values.ts";

test("a missing setting stops the caller; one Admin cleared is empty text", () => {
  const values = liveValues([{ key: "words", value: "is colicking" }, { key: "cleared", value: null }, { key: "days", value: 3 }]);
  assert.deepEqual([textIn(values, "words"), textIn(values, "cleared")], ["is colicking", ""]);
  assert.throws(() => textIn(values, "gone"), SettingMissing);
  assert.throws(() => textIn(values, "days"), SettingMissing);
});

test("every setting is asked for once, in web addresses short enough for the database to take", () => {
  const names = Array.from({ length: 1000 }, (_, i) => `a_setting_with_a_long_name_${i}`);
  const groups = readGroups(names);
  assert.deepEqual(groups.flat(), names);
  for (const group of groups) assert.ok(encodeURIComponent(group.join(",")).length <= LETTERS_PER_READ);
  assert.deepEqual(readGroups(["aa", "bb", "cc"], 10), [["aa", "bb"], ["cc"]]);
  assert.deepEqual(readGroups([]), []);
});
