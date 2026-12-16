import { test } from "node:test";
import assert from "node:assert/strict";
import { vitalsText, outOfRange, parseVital } from "../../lib/vitals-form.ts";

test("vitalsText joins entered numbers", () => {
  assert.equal(vitalsText({ temp: "100.2", pulse: "36", resp: "16", weight: "1150" }), "Temp 100.2°F, pulse 36 bpm, respiration 16/min, weight 1,150 lb");
  assert.equal(vitalsText({}), "");
});
test("outOfRange flags values outside AAEP ranges", () => {
  assert.deepEqual(outOfRange({ temp: "102.5", pulse: "40" }).map((x) => x.key), ["temp"]);
  assert.equal(outOfRange({ temp: "100", pulse: "30", resp: "12" }).length, 0);
  assert.equal(parseVital("abc"), null);
});
