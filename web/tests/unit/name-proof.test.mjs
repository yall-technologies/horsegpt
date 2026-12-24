// Unit tests for the "same person" wording and the AI notes on name pairs.
//   node --test tests/unit/name-proof.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { proofLine } from "../../lib/name-proof.ts";
import { parsePairNotes } from "../../src/features/admin-support/domain/parse-pair-notes.ts";

test("proofLine says why in plain words and leaves out what isn't there", () => {
  assert.equal(proofLine({ reason: "Maiden and married name", horses: 1, checks: 12, first_year: 2019, last_year: 2023 }),
    "Maiden and married name · rode the same horse · 12 identical checks in PRCA and WPRA records, 2019 to 2023");
  assert.equal(proofLine({ horses: 3, checks: 1, first_year: 2020, last_year: 2020 }), "rode 3 of the same horses · 1 identical check in PRCA and WPRA records, 2020");
  assert.equal(proofLine({ horses: 0, checks: null }), "");
  assert.equal(proofLine({ horses: 3, checks: 12, first_year: 2019, last_year: 2023 }, "es"), "montó 3 de los mismos caballos · 12 premios idénticos en los registros de PRCA y WPRA, 2019 a 2023");
});

test("parsePairNotes keeps good notes and drops everything else", () => {
  const ok = { n: 1, says: "same", why: " Same horse. " };
  assert.deepEqual(parsePairNotes({ notes: [ok] }, 2), [{ n: 1, says: "same", why: "Same horse." }]);
  assert.deepEqual(parsePairNotes({ notes: [ok, { ...ok, says: "different" }] }, 2).length, 1);
  for (const bad of [{ ...ok, n: 3 }, { ...ok, n: 0 }, { ...ok, says: "join" }, { ...ok, why: "" }, null, "x"]) assert.deepEqual(parsePairNotes({ notes: [bad] }, 2), []);
  for (const bad of [null, "text", {}, { notes: "x" }]) assert.deepEqual(parsePairNotes(bad, 2), []);
  assert.equal(parsePairNotes({ notes: [{ ...ok, why: "a".repeat(900) }] }, 1)[0].why.length, 400);
});
