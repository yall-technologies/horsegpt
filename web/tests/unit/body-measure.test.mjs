// Weight tape, Henneke body condition score, cresty neck score.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BODY_SOURCES, bcsFromAreas, bcsName, CNS, cnsAdvice, DIVISOR_LB, estimateWeight, HENNEKE, HENNEKE_AREAS } from "../../lib/body-measure.ts";

test("weight: girth squared x length / 330 for a mature horse", () => {
  // 72 x 72 x 64 = 331,776 / 330 = 1005.4
  const r = estimateWeight(72, 64, "in");
  assert.equal(r.ok, true);
  assert.equal(r.lb, 1005);
  assert.equal(r.kg, 455.9);
});

test("weight: yearling 301 and weanling 280 divisors", () => {
  assert.deepEqual([DIVISOR_LB.adult, DIVISOR_LB.yearling, DIVISOR_LB.weanling], [330, 301, 280]);
  assert.equal(estimateWeight(60, 54, "in", "yearling").lb, Math.round((60 * 60 * 54) / 301));
  assert.equal(estimateWeight(50, 44, "in", "weanling").lb, Math.round((50 * 50 * 44) / 280));
});

test("weight: centimeters give the same answer as inches (11,900 formula)", () => {
  const a = estimateWeight(72, 64, "in");
  const b = estimateWeight(72 * 2.54, 64 * 2.54, "cm");
  assert.ok(Math.abs(a.lb - b.lb) <= 1);
  const kg = (182.88 ** 2 * 162.56) / 11900;
  assert.ok(Math.abs(b.kg - kg) < 1, `${b.kg} vs ${kg}`);
});

test("weight: rejects nonsense and warns for ponies and drafts", () => {
  assert.equal(estimateWeight(0, 60, "in").ok, false);
  assert.equal(estimateWeight(10, 60, "in").ok, false);
  assert.equal(estimateWeight(72, 5, "in").ok, false);
  assert.equal(estimateWeight(NaN, 60, "in").ok, false);
  assert.ok(estimateWeight(50, 45, "in").notes.some((n) => /pony/.test(n)));
  assert.ok(estimateWeight(90, 75, "in").notes.some((n) => /draft/.test(n)));
  assert.ok(!estimateWeight(72, 64, "in").notes.some((n) => /pony|draft/.test(n)));
});

test("Henneke: six areas, each with five described scores", () => {
  assert.equal(HENNEKE_AREAS.length, 6);
  for (const a of HENNEKE_AREAS) { assert.deepEqual(HENNEKE[a].steps.map((s) => s.score), [1, 3, 5, 7, 9]); }
});

test("Henneke: average of the areas to the nearest half point, with a plain meaning", () => {
  const all = (n) => Object.fromEntries(HENNEKE_AREAS.map((a) => [a, n]));
  assert.equal(bcsFromAreas({}), null);
  assert.equal(bcsFromAreas(all(5)).score, 5);
  assert.equal(bcsFromAreas(all(5)).name, "Moderate (ideal)");
  assert.equal(bcsFromAreas(all(5)).tone, "ok");
  assert.equal(bcsFromAreas({ ...all(5), ribs: 4 }).score, 5); // 4.83 -> 5
  assert.equal(bcsFromAreas({ ...all(5), ribs: 3, loin: 4 }).score, 4.5); // 4.5
  assert.equal(bcsFromAreas(all(3)).tone, "bad");
  assert.equal(bcsFromAreas(all(7)).tone, "warn");
  assert.match(bcsFromAreas(all(8)).plain, /laminitis/);
  assert.equal(bcsFromAreas({ neck: 6, withers: 6 }).counted, 2);
  assert.equal(bcsFromAreas({ neck: 12 }), null);
  assert.equal(bcsName(1), "Poor");
  assert.equal(bcsName(9), "Extremely fat");
});

test("cresty neck: 0 to 5, 3 or more is the risk cut-off", () => {
  assert.deepEqual(CNS.map((c) => c.score), [0, 1, 2, 3, 4, 5]);
  assert.equal(cnsAdvice(2).risk, false);
  assert.equal(cnsAdvice(3).risk, true);
  assert.equal(cnsAdvice(5).risk, true);
  assert.equal(cnsAdvice(9).risk, true);
});

test("sources are listed with what they support", () => {
  for (const s of BODY_SOURCES) { assert.match(s.href, /^https:\/\//); assert.ok(s.supports.length > 10); assert.ok(s.checked.length > 5); }
});
