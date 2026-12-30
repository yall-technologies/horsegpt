// A positive Coggins never saves with a plain "Saved": what the member reads, in English and Spanish.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { positiveCoggins, positiveSaved } from "../../lib/coggins-saved.ts";
import { cardFor, parseQuickLog } from "../../lib/quick-log.ts";
import { spanishSentence } from "../../src/core/i18n/es-sentences.ts";

const TODAY = "2026-12-29";
const BARN = { today: TODAY, horses: [{ id: "h1", name: "Pos", barnName: null }, { id: "h2", name: "Sample Dusty", barnName: null }], clients: [] };
const draft = (said) => { const r = parseQuickLog(said, BARN); assert.equal(r.ok, true, said); return r.draft; };

test("a saved positive says so, says to look at the paper and call the vet, and never sounds like good news", () => {
  const said = positiveSaved("Sample Dusty", "2026-11-02");
  assert.equal(said.warn, true);
  assert.equal(said.message, said.lines.join(" "));
  for (const words of [/reads POSITIVE/, /Look at the paper/, /call your vet now/, /tested Nov 2, 2026/]) assert.match(said.message, words);
  assert.doesNotMatch(said.message, /good until|reminder|calendar/i);
});
test("every line has its Spanish", () => {
  const es = positiveSaved("Sample Dusty", "2026-11-02", "Next one is on the calendar for Mar 29, 2027.").lines.map((line) => { const said = spanishSentence(line); assert.ok(said, line); return said; });
  assert.match(es.join(" "), /Coggins de Sample Dusty, prueba del 2 nov 2026\. Dice POSITIVO: llama a tu veterinario ahora/);
});
test("only a Coggins that says positive is a warning", () => {
  for (const said of ["Positive", "positive", "Reactive", "Positivo"]) assert.equal(positiveCoggins("coggins", said), true, said);
  for (const said of ["Negative", "Non-reactive", "Waiting on the lab", "", undefined]) assert.equal(positiveCoggins("coggins", said), false, String(said));
  assert.equal(positiveCoggins("vet_visit", "Positive"), false);
});
test("quick log: a positive is warned about on the card, keeps the member's words and books no usual next test", () => {
  const said = "Sample Dusty coggins came back positive", d = draft(said);
  assert.equal(d.positiveWords, said);
  assert.equal(d.nextDueOn, null);
  const { flags } = cardFor(d, TODAY);
  assert.equal(flags.every((f) => f.level === "call"), true);
  assert.match(flags.map((f) => f.text).join(" "), /reads POSITIVE.*Look at the paper/);
  assert.equal(draft("Sample Dusty coggins came back positive, due in 3 months").nextDueOn, "2027-03-29", "a day the member asked for is kept");
});
test("quick log: any other Coggins is as before, also for a horse whose name sounds like it", () => {
  for (const said of ["Sample Dusty coggins today", "Sample Dusty coggins negative", "Pos coggins today"]) {
    const d = draft(said);
    assert.equal(d.positiveWords, null, said);
    assert.equal(d.nextDueOn, "2027-12-29", said);
    assert.deepEqual(cardFor(d, TODAY).flags, []);
  }
});
