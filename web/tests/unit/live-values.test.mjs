import { test } from "node:test";
import assert from "node:assert/strict";
import { SettingMissing, liveValues, textIn } from "../../src/core/policy/live-values.ts";

test("a missing setting stops the caller; one Admin cleared is empty text", () => {
  const values = liveValues([{ key: "words", value: "is colicking" }, { key: "cleared", value: null }, { key: "days", value: 3 }]);
  assert.deepEqual([textIn(values, "words"), textIn(values, "cleared")], ["is colicking", ""]);
  assert.throws(() => textIn(values, "gone"), SettingMissing);
  assert.throws(() => textIn(values, "days"), SettingMissing);
});
