// A calm foot check speaks only for the feet somebody checked.
import assert from "node:assert/strict";
import test from "node:test";
import { FEET, feetLeftOut } from "../../lib/laminitis.ts";

const read = { pulse: "normal", heat: "normal" }, all = Object.fromEntries(FEET.map((f) => [f.key, read]));

test("a foot with nothing, or only half of it read, is named as left out", () => {
  assert.deepEqual(feetLeftOut(all), []);
  assert.deepEqual(feetLeftOut({}), FEET.map((f) => f.label));
  assert.deepEqual(feetLeftOut({ ...all, lh: { pulse: "normal" }, rh: undefined }), ["Left hind", "Right hind"]);
  assert.deepEqual(feetLeftOut({ ...all, lf: { heat: "hot" } }), ["Left front"]);
});
