import { test } from "node:test";
import assert from "node:assert/strict";
import { amountCents, matchHotPath } from "../../src/features/chat-ai/domain/hot-paths.ts";
import { withoutLookupCode } from "../../src/core/ai/written-answer.ts";
import { disciplineSpellings, stateCode } from "../../src/features/uploads-documents/domain/page-filter.ts";

test("a question about splits is answered, never turned into a money order", () => {
  for (const q of [
    "What is the time split between 1D and 2D in a half-second 4D?",
    "How is prize money split across divisions in a 4D?",
    "How is a $1,000 purse split 4 ways?",
    "¿Cómo se divide el split de 500 en un 4D?",
    "Split the class into a 4D",
  ]) assert.equal(matchHotPath(q), null, q);
});

test("an order to split a cost still opens the money screen", () => {
  for (const q of ["Split the $60 feed bill with my barn", "Add expense 45.50 farrier", "Can you split $1,200 hay with Pat"])
    assert.equal(matchHotPath(q)?.key, "add_expense_or_split", q);
});

test("amounts are read as money, not from words such as 4D or 2nd", () => {
  assert.equal(amountCents("a 4D and the 2nd run"), null);
  assert.equal(amountCents("hay was $1,200.50"), 120050);
  assert.equal(amountCents("feed 45"), 4500);
  assert.equal(amountCents("feed was 45."), 4500);
});

test("a state is found by its name or its letters, and a discipline in any spelling", () => {
  assert.equal(stateCode("oklahoma"), "OK");
  assert.equal(stateCode(" ut "), "UT");
  assert.equal(stateCode("Alberta"), null);
  assert.deepEqual(disciplineSpellings("Barrel Racing"), ["Barrel Racing", "barrel racing", "Barrel racing"]);
});

test("a lookup's own name never reaches the member, whole or half-arrived", () => {
  const said = "We hold no page for him [search_app_horses], so this is from the web [6][7]. See [the_page](/horses/1).";
  assert.equal(withoutLookupCode(said), "We hold no page for him , so this is from the web [6][7]. See [the_page](/horses/1).");
  let shown = "";
  for (let i = 1; i <= said.length; i++) {
    const clean = withoutLookupCode(said.slice(0, i));
    assert.ok(clean.startsWith(shown), `letters already shown changed at ${i}`);
    shown = clean;
  }
  assert.equal(shown, withoutLookupCode(said));
});
