// Unit tests for the Tools area: weight, body condition and height.
// node --test tests/unit/tools-weight.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weightTapeLb, weightTapeFromCm, weightByType, foalWeightLb, HORSE_TYPES, FOAL_LAST_DAY } from "../../src/features/tools/domain/weight.ts";
import { HENNEKE, conditionTone } from "../../src/features/tools/domain/body-condition.ts";
import { heightAll, PONY_MAX_IN } from "../../src/features/tools/domain/height.ts";
import { parseHands, handsToInches, inchesToHands } from "../../lib/units-system.ts";

const near = (a, b, tol = 0.01) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test("weight tape: girth² × length ÷ 330", () => {
  near(weightTapeLb(72, 66), (72 * 72 * 66) / 330);
  near(weightTapeLb(72, 66), 1036.8, 0.1);
  near(weightTapeFromCm(72 * 2.54, 66 * 2.54), 1036.8, 0.1);
  assert.equal(weightTapeLb(0, 66), null);
  assert.equal(weightTapeLb(200, 66), null);
});

test("weight by type: every type answers, with an ideal weight", () => {
  const m = { girth: 74, length: 64, height: 60, neck: 38 };
  for (const { key } of HORSE_TYPES) {
    const r = weightByType(key, m);
    assert.ok(r && r.lb > 0 && r.idealLb > 0, key);
  }
  near(weightByType("stock", m).lb, (74 ** 1.486 * 64 ** 0.554 * 60 ** 0.599 * 38 ** 0.173) / 114);
  near(weightByType("stock", m).idealLb, 15.58 * 60 + 23.52 * 64 - 1269);
  assert.equal(weightByType("stock", { ...m, neck: 0 }), null);
});

test("foal weight: pounds, 10% more from day 28, up to day 90", () => {
  near(foalWeightLb(32, 1), 100);
  near(foalWeightLb(32, 28), 110);
  assert.ok(foalWeightLb(32, FOAL_LAST_DAY));
  assert.equal(foalWeightLb(32, FOAL_LAST_DAY + 1), null);
  assert.equal(foalWeightLb(25, 5), null);
});

test("Henneke scale has 9 scores with 5 as moderate, and a tone for each", () => {
  assert.equal(HENNEKE.length, 9);
  assert.match(HENNEKE[4].name, /Moderate/);
  assert.deepEqual(HENNEKE.map((h) => conditionTone(h.name)), ["bad", "bad", "bad", "warn", "ok", "ok", "warn", "bad", "bad"]);
});

test("hands, inches and centimetres, with half inches and the pony line", () => {
  assert.equal(parseHands("15.2"), 62); assert.equal(parseHands("16 hh"), 64); assert.equal(parseHands("15.5"), null);
  assert.equal(handsToInches(14.3), 59); assert.equal(inchesToHands(62), "15.2");
  const h = heightAll(62); near(h.cm, 157.48); assert.equal(h.hands, "15.2");
  assert.equal(heightAll(62.5).hands, "15.2½");
  assert.equal(heightAll(PONY_MAX_IN).pony, true);
  assert.equal(heightAll(PONY_MAX_IN + 0.5).pony, false);
});

test("the draft horse type doesn't share its words with a draft bill or show: Spanish keeps one meaning for each word", () => {
  const es = JSON.parse(readFileSync(new URL("../../src/core/i18n/es-ui.json", import.meta.url), "utf8"));
  assert.equal(HORSE_TYPES.find((t) => t.key === "draft").label, "Draft horse");
  assert.deepEqual([es["Draft horse"], es.Draft], ["Caballo de tiro", "Borrador"]);
});
