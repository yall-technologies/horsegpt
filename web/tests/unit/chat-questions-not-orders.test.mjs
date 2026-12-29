import { QUESTION_WORDS } from "./chat-check-rules.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { amountCents, matchHotPath } from "../../src/features/chat-ai/domain/hot-paths.ts";
import { divisionLabel } from "../../lib/division-words.ts";
import { isWritten, withoutLookupCode } from "../../src/core/ai/written-answer.ts";
import { byWords, disciplineSpellings, fitsDiscipline, isListing, searchWords, stateCode } from "../../src/features/uploads-documents/domain/page-filter.ts";

test("a question about splits is answered, never turned into a money order", () => {
  for (const q of [
    "What is the time split between 1D and 2D in a half-second 4D?",
    "How is prize money split across divisions in a 4D?",
    "How is a $1,000 purse split 4 ways?",
    "¿Cómo se divide el split de 500 en un 4D?",
    "Split the class into a 4D",
    "Can I split $900 three ways?", "Could you explain how to split $900?", "Tell me how to split $500", "Hey, how do I split $900?",
    "Do we split a $300 vet bill?", "Do you remind people about shots?", "Was the 500 split fair?", "Would it be fair to split $900?",
    "I want to know how to split 900 dollars", "I'd like to know how to split $900",
  ]) assert.equal(matchHotPath(q, undefined, undefined, QUESTION_WORDS), null, q);
});

test("an order to split a cost still opens the money screen", () => {
  for (const q of ["Split the $60 feed bill with my barn", "Add expense 45.50 farrier", "Can you split $1,200 hay with Pat", "Hey, could you split $900 with Pat?", "Do a split of $900"])
    assert.equal(matchHotPath(q, undefined, undefined, QUESTION_WORDS)?.key, "add_expense_or_split", q);
});

test("an order to be reminded stays one, however it opens", () => {
  for (const q of ["When I get home remind me to feed", "When the farrier comes remind me to pay", "If it rains remind me to blanket", "Please remind me to feed?"])
    assert.equal(matchHotPath(q, undefined, undefined, QUESTION_WORDS)?.key, "add_reminder", q);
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

test("a lookup's own name never reaches the member, whole or half-arrived, and other brackets stay", () => {
  const names = ["search_app_horses", "web_search"];
  const said = "We hold no page for him [search_app_horses], so this is from the web [6][7]. Dear [first_name], see [web_search](/horses/1) [yes]";
  const end = "We hold no page for him , so this is from the web [6][7]. Dear [first_name], see [web_search](/horses/1) [yes]";
  assert.equal(withoutLookupCode(said, names), end);
  let shown = "";
  for (let i = 1; i <= said.length; i++) {
    const clean = withoutLookupCode(said.slice(0, i), names, true);
    assert.ok(clean.startsWith(shown), `letters already shown changed at ${i}`);
    assert.ok(!clean.includes("[search_app"), clean);
    shown = clean;
  }
  assert.equal(isWritten("[search_app_horses]", names), false);
  assert.equal(isWritten("No page [search_app_horses]", names), true);
  assert.equal(withoutLookupCode("Ends with [web_sea", names, true), "Ends with ");
  assert.equal(withoutLookupCode("Ends with [web_sea", names), "Ends with [web_sea");
});

test("pages: near spellings fit, and a listing by place or discipline is told apart from a search by name", () => {
  assert.ok(fitsDiscipline("barrels", ["Barrel racing"]));
  assert.ok(fitsDiscipline("Team Roping", ["team roping", "cutting"]));
  assert.ok(!fitsDiscipline("racing cutters", ["Barrel racing"]));
  assert.ok(!fitsDiscipline("{}", ["Barrel racing"]));
  assert.deepEqual(disciplineSpellings('bar{rel"'), ["bar rel", "Bar rel", "Bar Rel"]);
  for (const where of [{}, { state: "OK" }, { words: "barn", city: "Lehi" }, { words: "barn", discipline: "cutting" }]) assert.ok(isListing(where));
  assert.ok(!isListing({ words: "Sample Farm" }));
  for (const words of ["  ", "%%", "**", ". ", "a ", "*a*", "__"]) assert.ok(isListing({ words }), `"${words}" is no name`);
  assert.equal(searchWords("** "), undefined);
  assert.equal(searchWords("Sample*Farm"), "Sample Farm");
  assert.deepEqual(byWords("%x%"), ["name.ilike.%x%,about.ilike.%x%,city.ilike.%x%", "name.ilike.%x%,is_minor.eq.false"]);
});

test("the AI hears what a sheet wrote in the division column in plain words, never as a division", () => {
  assert.deepEqual(["NT", "SCR", "-", "2D", null].map(divisionLabel), ["No time", "Scratched", "No division listed", "2D", null]);
  const lookup = readFileSync(new URL("../../src/features/chat-ai/services/tools-results.ts", import.meta.url), "utf8");
  assert.ok(lookup.includes("division: divisionLabel(p.division)") && lookup.includes("countParts(h.results, counts.get(h))"));
});
